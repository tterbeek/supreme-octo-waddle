import { createClient } from "npm:@supabase/supabase-js@2";
import { acceptsBillingEvent, membership, profiles, validPhoto } from "../_shared/plus.ts";

const env = (key: string) => Deno.env.get(key);
const db = createClient(
  env("SUPABASE_URL")!,
  env("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const storage = db.storage.from("actvity-notes");
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
};
const reply = (status: number, message = "") =>
  Response.json({ message }, { headers, status });
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function sync(u: string, sandbox: boolean, force: boolean) {
  if (!force) {
    const { data } = await db
      .from("plus_memberships")
      .select("checked_at")
      .eq("user_id", u)
      .eq("sandbox", sandbox)
      .maybeSingle();
    if (data && Date.now() - Date.parse(data.checked_at) < 300000) return;
  }
  const key = env(sandbox ? "RC_SANDBOX_SECRET" : "RC_PRODUCTION_SECRET");
  if (!key) throw Error("Unavailable");
  const response = await fetch(
    "https://api.revenuecat.com/v1/subscribers/" + u,
    {
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw Error("Provider unavailable");
  const { subscriber, request_date_ms } = await response.json();
  if (!Number.isFinite(request_date_ms)) throw Error("Missing version");
  const { error } = await db.rpc("plus_reconcile", {
    u,
    test: sandbox,
    checked: new Date(request_date_ms).toISOString(),
    ...membership(subscriber, sandbox),
  });
  if (error) throw error;
}

type Lease = {
  user_id: string;
  activity_id: string;
  id: string;
  slots: number;
  enhanced: boolean;
};
function paths(l: Lease) {
  return Array.from({ length: l.slots }, (_, i) => {
    const file = l.activity_id + "-" + l.id + "-" + i + ".jpg";
    return [l.user_id + "/" + file, l.user_id + "/thumb/" + file];
  }).flat();
}
async function cleanup() {
  const { data, error } = await db
    .from("plus_uploads")
    .select("*")
    .lt("expires", new Date(Date.now() - 60000).toISOString())
    .limit(25);
  if (error) throw error;
  for (const lease of data) {
    const result = await storage.remove(paths(lease));
    if (!result.error)
      await db.from("plus_uploads").delete().eq("id", lease.id);
  }
}
async function upload(req: Request, u: string) {
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 38_000_000)
    return reply(413, "Choose fewer or smaller photos.");
  const form = await req.formData();
  const entry = String(form.get("entry"));
  const files = form.getAll("file");
  const amount = files.length / 2;
  if (
    !uuid.test(entry) ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > 5
  )
    return reply(400);
  const coords = JSON.parse(String(form.get("coords")));
  if (
    !Array.isArray(coords) ||
    coords.length !== amount ||
    coords.some(
      (c) =>
        c !== null &&
        (!Number.isFinite(c?.lat) ||
          !Number.isFinite(c?.lng) ||
          Math.abs(c.lat) > 90 ||
          Math.abs(c.lng) > 180),
    )
  )
    return reply(400);
  const { data, error } = await db
    .rpc("plus_reserve", {
      u,
      entry,
      amount,
      replace_all: form.get("replace") === "true",
    })
    .single<Lease>();
  if (error || !data)
    return reply(
      409,
      error?.message === "Allowance exceeded"
        ? "Not enough photo slots. Choose fewer photos or continue without them."
        : "Check the photo limit and try again.",
    );
  const names = paths(data);
  try {
    for (const [i, file] of files.entries()) {
      const profile =
        i % 2
          ? profiles.thumbnail
          : data.enhanced
            ? profiles.enhanced
            : profiles.standard;
      if (
        !(file instanceof File) ||
        file.type !== "image/jpeg" ||
        file.size > profile.bytes ||
        !validPhoto(new Uint8Array(await file.arrayBuffer()), profile)
      )
        throw Error("Unsupported photo");
      const result = await storage.upload(names[i], file, {
        contentType: "image/jpeg",
      });
      if (result.error) throw result.error;
    }
    const result = await db.rpc("plus_finish", { u, token: data.id, coords });
    if (result.error) throw result.error;
    return reply(200);
  } catch {
    // Never delete files on an ambiguous commit. Only unconsumed leases are swept.
    await db
      .from("plus_uploads")
      .update({ expires: new Date().toISOString() })
      .eq("id", data.id);
    return reply(
      409,
      "Could not confirm upload. Check your photos before retrying.",
    );
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405);
  const auth = req.headers.get("authorization") ?? "";
  const authorized = (name: string) =>
    !!env(name) && auth === "Bearer " + env(name);
  try {
    if (authorized("PLUS_CLEANUP_SECRET")) {
      await cleanup();
      return reply(200);
    }
    const { data: config } = await db.from("plus_config").select("*").single();
    if (authorized("RC_WEBHOOK_SECRET")) {
      const { event } = await req.json();
      if (!event?.id) return reply(400);
      if (event.type === "TEST") return reply(200);
      if (!config) return reply(503);
      if (!acceptsBillingEvent(event.type, event.environment, config.sandbox)) return reply(200);
      if (!config.enabled) return reply(503);
      const ids = [
        event.app_user_id,
        event.original_app_user_id,
        ...(event.aliases ?? []),
        ...(event.transferred_from ?? []),
        ...(event.transferred_to ?? []),
      ];
      await Promise.all(
        [...new Set<string>(ids.filter((id) => uuid.test(id)))].map((id) =>
          sync(id, config.sandbox, true),
        ),
      );
      return reply(200);
    }
    if (!auth.startsWith("Bearer ")) return reply(401);
    const {
      data: { user },
    } = await db.auth.getUser(auth.slice(7));
    if (!user) return reply(401);
    if (!config?.enabled) return reply(503);
    if (req.headers.get("content-type")?.startsWith("multipart/form-data"))
      return await upload(req, user.id);
    const { restore } = await req.json();
    await sync(user.id, config.sandbox, restore === true);
    return reply(200);
  } catch {
    return reply(503, "Unable to verify right now. Please try again.");
  }
});
