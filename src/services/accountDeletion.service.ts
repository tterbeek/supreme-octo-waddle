import { supabase } from "../supabaseClient";

export const DELETION_RECEIPT_KEY = "movenotes-account-deletion-receipt";
export const CLEAR_DELETED_ACCOUNT_EVENT = "movenotes:clear-deleted-account";
export type DeletionReceipt = { token: string; userId?: string };
export type DeletionResult = { state: "pending" | "complete"; stravaUnconfirmed: boolean; polarConnected: boolean; userId?: string };
export type DeletionPolicy = { available: boolean; backupDays: number | null; logDays: number | null };

async function deletionCall<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.functions.invoke("account-deletion", { body, signal });
  if (error) {
    const response = error.context as Response | undefined;
    const message = await response?.json?.().catch(() => null);
    throw Object.assign(new Error(message?.error || "Could not reach the deletion service."), { status: response?.status });
  }
  return data as T;
}

export const deletionPolicy = () => deletionCall<DeletionPolicy>({ action: "policy" });
export const deletionStatus = (receipt: string, signal?: AbortSignal) =>
  deletionCall<DeletionResult>({ action: "status", receipt }, signal);
export const confirmAccountDeletion = (receipt: string, email: string, code: string, expectedUser?: string) =>
  deletionCall<DeletionResult>({ action: "confirm", receipt, email, code, expectedUser, confirm: true });

export async function sendDeletionCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error && (error.status === 429 || (error.status ?? 0) >= 500)) {
    throw Error("Could not send another code yet. Wait and try again.");
  }
}

export function readDeletionReceipt(): DeletionReceipt | null {
  try {
    const receipt = JSON.parse(localStorage.getItem(DELETION_RECEIPT_KEY) ?? "null");
    return typeof receipt?.token === "string" ? receipt : null;
  } catch { return null; }
}

export function saveDeletionReceipt(receipt: DeletionReceipt | null) {
  try {
    if (receipt) localStorage.setItem(DELETION_RECEIPT_KEY, JSON.stringify(receipt));
    else localStorage.removeItem(DELETION_RECEIPT_KEY);
  } catch { /* The current page can still check its in-memory receipt. */ }
}

export async function clearDeletedAccountData(receipt: DeletionReceipt) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user.id !== receipt.userId) return true;
  const tasks: Promise<unknown>[] = [];
  if (receipt.userId) {
    window.dispatchEvent(new CustomEvent(CLEAR_DELETED_ACCOUNT_EVENT, {
      detail: { userId: receipt.userId, waitUntil: (task: Promise<unknown>) => tasks.push(task) },
    }));
  }
  // An Auth ban can make signOut return an error. App-owned storage is cleared
  // independently. Preserve the native bundle's anti-rollback sequence marker.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith("movenotes-update-sequence:")) localStorage.removeItem(key);
  }
  sessionStorage.clear();
  saveDeletionReceipt(receipt);
  if ("caches" in window) {
    tasks.push(caches.keys().then(keys => Promise.all(keys
      .filter(key => !key.startsWith("workbox-precache"))
      .map(key => caches.delete(key)))));
  }
  const results = await Promise.allSettled(tasks);
  return results.every(task => task.status === "fulfilled");
}
