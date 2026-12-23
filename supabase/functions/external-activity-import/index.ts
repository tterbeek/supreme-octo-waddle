import { createClient } from "npm:@supabase/supabase-js@2";
import { handleExternalActivityImport } from "../_shared/externalActivityImport.ts";

Deno.serve(request => handleExternalActivityImport(request, async (token, activity) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await admin.rpc("import_external_activity", { p_token: token, ...activity });
  if (error || !data) throw new Error("Import RPC failed");
  return data;
}));
