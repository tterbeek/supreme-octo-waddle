import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  createAccountDeletionHandler, performAccountDeletion,
  type DeletionJob, type DeletionStatus, type DeletionStep,
} from "../_shared/accountDeletion.ts";
import { revokeStravaAuthorization } from "../_shared/stravaAuthorization.ts";

function days(name: string, minimum = 0) {
  const raw = Deno.env.get(name);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return value >= minimum && value <= 3650 ? value : null;
}

const url = Deno.env.get("SUPABASE_URL")!;
const boundedFetch: typeof fetch = (input, init) => fetch(input, {
  ...init,
  signal: AbortSignal.any([AbortSignal.timeout(10_000), ...(init?.signal ? [init.signal] : [])]),
});
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: boundedFetch } };
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
const anonymousKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const retention = { backupDays: 0, logDays: days("ACCOUNT_DELETION_LOG_DAYS") };
const workerSecret = Deno.env.get("ACCOUNT_DELETION_WORKER_SECRET");
const configured = !!(workerSecret && workerSecret.length >= 32 && retention.logDays !== null);

async function rpc<T>(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw Error("Deletion database operation failed.");
  return data as T;
}

function jobArgs(job: DeletionJob) {
  return { p_user: job.user_id, p_lease: job.lease_token };
}

async function work(receipt?: string) {
  const [job] = await rpc<DeletionJob[]>("account_deletion_claim", receipt ? { p_receipt_hash: receipt } : {});
  if (!job) return;
  await performAccountDeletion(job, {
    async ban(user) {
      const { error } = await admin.auth.admin.updateUserById(user, { ban_duration: "876000h" });
      if (error && error.code !== "user_not_found") throw Error("Could not close the account.");
    },
    async revokeStrava(user) {
      const { data, error } = await admin.from("user_strava_connections").select("access_token,refresh_token").eq("user_id", user).maybeSingle();
      if (error) throw Error("Could not read the Strava connection.");
      if (!data) return true;
      const id = Deno.env.get("STRAVA_CLIENT_ID");
      const secret = Deno.env.get("STRAVA_CLIENT_SECRET");
      return await revokeStravaAuthorization(data, id && secret ? { id, secret } : null, async tokens => {
        if (!await rpc<boolean>("account_deletion_refresh_strava", {
          ...jobArgs(job), p_access: tokens.access_token, p_refresh: tokens.refresh_token, p_expires: new Date(tokens.expires_at * 1000).toISOString(),
        })) throw Error("Deletion lease expired.");
      });
    },
    async progress(entry, step: DeletionStep) {
      if (!await rpc<boolean>("account_deletion_progress", { ...jobArgs(entry), p_step: step })) throw Error("Deletion lease expired.");
    },
    async prepare(entry) {
      if (!await rpc<boolean>("account_deletion_prepare", jobArgs(entry))) throw Error("Deletion lease expired.");
    },
    files: entry => rpc("account_deletion_files", jobArgs(entry)),
    async remove(bucket, paths) {
      const { error } = await admin.storage.from(bucket).remove(paths);
      if (error) throw Error("Could not remove user files.");
    },
    async deleteAuth(user) {
      const { error } = await admin.auth.admin.deleteUser(user, false);
      if (error && error.code !== "user_not_found") throw Error("Could not remove the account.");
    },
  });
}

Deno.serve(createAccountDeletionHandler({
  ready: configured, retention, workerSecret,
  async verify(email, code) {
    // A separate short-lived client validates the code without returning its
    // session or storing Auth tokens in the deletion queue.
    const client = createClient(url, anonymousKey, options);
    const { data, error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
    if (error && (error.status === 429 || (error.status ?? 0) >= 500)) throw Error("Verification unavailable.");
    return error || !data.user?.email_confirmed_at ? null : data.user.id;
  },
  begin: (user, hash) => rpc("account_deletion_begin", { p_user: user, p_receipt_hash: hash }),
  status: hash => rpc<DeletionStatus | null>("account_deletion_status", { p_receipt_hash: hash }),
  work,
  defer(task) {
    const safeTask = task.catch(() => {});
    const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil(task: Promise<unknown>): void } }).EdgeRuntime;
    runtime?.waitUntil(safeTask);
  },
}));
