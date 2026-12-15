import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const {
  API_URL: url,
  ANON_KEY: key,
  SERVICE_ROLE_KEY: adminKey,
} = JSON.parse(await readFile(process.argv[2], "utf8"));
assert.equal(url, "http://127.0.0.1:55321");
const folder = await mkdtemp(join(tmpdir(), "mn-plus-"));
const entry = new URL("../supabase/functions/plus/index.ts", import.meta.url)
  .href;
const hook = crypto.randomUUID();
const endpoint = "http://127.0.0.1:5591";
await writeFile(
  join(folder, "test.ts"),
  `
const serve=Deno.serve;
Deno.serve=handler=>serve({hostname:"127.0.0.1",port:5591},handler);
const original=fetch;
let count=0;
globalThis.fetch=(url,options)=>{
 if(!String(url).startsWith("https://api.revenuecat.com/v1/subscribers/"))return original(url,options);
 count++;
 if(count===3)return Promise.resolve(new Response("",{status:503}));
 const expires_date=new Date(Date.now()+3600000).toISOString();
 const active=count===2;
 return Promise.resolve(Response.json({request_date_ms:Date.now(),subscriber:{
 entitlements:active?{plus:{product_identifier:"plan",expires_date}}:{},
 subscriptions:active?{plan:{is_sandbox:true,store:"play_store",expires_date}}:{}
 }}));
};
await import(${JSON.stringify(entry)});
`,
);
const server = spawn(
  process.env.MOVENOTES_TEST_DENO || "deno",
  [
    "run",
    "--no-config",
    "--no-lock",
    "--allow-env",
    "--allow-net=127.0.0.1",
    join(folder, "test.ts"),
  ],
  {
    cwd: folder,
    env: {
      ...process.env,
      SUPABASE_URL: url,
      SUPABASE_SERVICE_ROLE_KEY: adminKey,
      RC_WEBHOOK_SECRET: hook,
      RC_SANDBOX_SECRET: "fixture",
    },
    stdio: ["ignore", "ignore", "inherit"],
  },
);
const admin = createClient(url, adminKey);
const client = createClient(url, key);
const email = crypto.randomUUID() + "@example.test",
  password = crypto.randomUUID();
let uid;
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(endpoint).catch(() => null)) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.ifError(result.error);
  uid = result.data.user.id;
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  const token = login.data.session.access_token;
  const call = async (body, secret = token) =>
    fetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + secret },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  const event = { event: { id: "example", app_user_id: uid, type: "RENEWAL", environment: "SANDBOX" } };
  assert.equal((await call(event, "invalid")).status, 401);
  assert.equal((await call({})).status, 200);
  const bucket = "actvity-notes";
  const buckets = await admin.storage.listBuckets();
  if (!buckets.data.some((b) => b.id === bucket))
    assert.ifError((await admin.storage.createBucket(bucket)).error);
  const ids = Array.from({ length: 51 }, () => crypto.randomUUID());
  assert.ifError(
    (
      await admin
        .from("activities")
        .insert(
          ids.map((id, i) => ({
            id,
            user_id: uid,
            type: "walk",
            date: "2026-01-01",
            note_image_url: i < 49 ? "old-" + i : null,
          })),
        )
    ).error,
  );
  const jpeg = async (width) =>
    new Blob(
      [
        await sharp({
          create: { width, height: 80, channels: 3, background: "white" },
        })
          .jpeg()
          .toBuffer(),
      ],
      { type: "image/jpeg" },
    );
  const small = await jpeg(200),
    large = await jpeg(2000);
  const upload = (id, image) => {
    const body = new FormData();
    body.set("entry", id);
    body.set("coords", "[null]");
    body.append("file", image, "image.jpg");
    body.append("file", small, "thumb.jpg");
    return call(body);
  };
  assert.ok(
    (await client.storage.from(bucket).upload(uid + "/bad.jpg", small)).error,
  );
  assert.equal((await upload(ids[49], large)).status, 409);
  const results = await Promise.all(
    ids.slice(49).map((id) => upload(id, small)),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const state = async () => {
    const { data, error } = await client.rpc("plus_status");
    assert.ifError(error);
    return data;
  };
  assert.equal((await state()).count, 50);
  assert.equal((await call(event, hook)).status, 200);
  assert.equal((await state()).active, true);
  assert.equal((await upload(ids[50], large)).status, 200);
  assert.equal((await call(event, hook)).status, 503);
  assert.equal((await state()).active, true);
  assert.equal((await call(event, hook)).status, 200);
  assert.equal((await state()).active, false);
  assert.equal((await state()).count, 51);
  console.log(
    "Plus local Auth, simultaneous Storage uploads, quality, webhook retry, expiry passed.",
  );
} finally {
  server.kill();
  if (uid) {
    const { data } = await admin
      .from("activity_photos")
      .select("image_path,thumb_path")
      .eq("user_id", uid);
    if (data?.length)
      await admin.storage
        .from("actvity-notes")
        .remove(data.flatMap((p) => [p.image_path, p.thumb_path]));
    await admin.auth.admin.deleteUser(uid);
  }
  await rm(folder, { recursive: true, force: true });
}
