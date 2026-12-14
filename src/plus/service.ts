import { supabase } from "../supabaseClient";
export type Status = {
  user: string;
  enabled: boolean;
  active: boolean;
  count: number;
  dismissed: boolean;
  sandbox: boolean;
  checked: string | null;
  until: string | null;
  store: string | null;
  renewing: boolean;
};
export const changed = "movenotes:plus-changed";
export async function readStatus(user: string) {
  const { data, error } = await supabase.rpc("plus_status");
  if (
    error ||
    !data ||
    typeof data !== "object" ||
    !("user" in data) ||
    data.user !== user
  )
    throw Error("Cannot verify your photo allowance. Please try again.");
  return data as Status;
}
export async function verify(user: string, restore = false) {
  if ((await supabase.auth.getSession()).data.session?.user.id !== user)
    throw Error("Account changed");
  const { error } = await supabase.functions.invoke("plus", {
    body: { restore },
  });
  if (error) throw error;
  return readStatus(user);
}
