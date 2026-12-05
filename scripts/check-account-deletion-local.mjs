import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { API_URL: url, ANON_KEY: anonKey, SERVICE_ROLE_KEY: adminKey } = JSON.parse(await readFile(process.argv[2], "utf8"));
assert.equal(url, "http://127.0.0.1:55321", "This destructive check only accepts the isolated Supabase verification port.");
assert.ok(anonKey && adminKey);
const port = 5589;

const directory = await mkdtemp(join(tmpdir(), "movenotes-deletion-e2e-"));
const entry = new URL("../supabase/functions/account-deletion/index.ts", import.meta.url).href;
await writeFile(join(directory, "server.ts"), `
const serve = Deno.serve;
Deno.serve = (handler) => serve({hostname: "127.0.0.1", port: ${port}}, handler);
await import(${JSON.stringify(entry)});
`);
const workerSecret = crypto.randomUUID() + crypto.randomUUID();
const worker = spawn(process.env.MOVENOTES_TEST_DENO || "deno", [
  "run", "--no-config", "--no-lock", "--allow-env", "--allow-net=127.0.0.1", join(directory, "server.ts"),
], {
  cwd: directory,
  env: {
    ...process.env,
    SUPABASE_URL: url, SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: adminKey,
    ACCOUNT_DELETION_LOG_DAYS: "1",
    ACCOUNT_DELETION_WORKER_SECRET: workerSecret,
  },
  stdio: ["ignore", "ignore", "inherit"],
});

async function request(path, { method = "POST", key = adminKey, token = key, body, raw } = {}) {
  const response = await fetch(url + path, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": raw === undefined ? "application/json" : "image/png" },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, ok: response.ok, data: await response.json().catch(() => null) };
}
async function edge(body) {
  const response = await fetch(`http://127.0.0.1:${port}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-deletion-worker": workerSecret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, data: await response.json() };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const email = `delete-${crypto.randomUUID()}@example.test`;
const password = crypto.randomUUID();
const bucket = "actvity-notes";
const users = [];
try {
  let policy;
  for (let attempt = 0; attempt < 100; attempt++) {
    policy = await edge({ action: "policy" }).catch(() => null);
    if (policy?.status === 200) break;
    await sleep(250);
  }
  assert.equal(policy?.data.available, true, "local deletion service starts without an external ledger");
  for (const address of [email, `keep-${email}`]) {
    const created = await request("/auth/v1/admin/users", { body: { email: address, password, email_confirm: true } });
    assert.equal(created.ok, true, `fixture account creation HTTP ${created.status}`);
    const user = created.data.id;
    users.push(user);
    assert.ok((await request("/rest/v1/activities", { body: { user_id: user, type: "walk", date: new Date().toISOString().slice(0, 10) } })).ok);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0u8AAAAASUVORK5CYII=", "base64");
    const upload = await request(`/storage/v1/object/${bucket}/${user}/proof.png`, { raw: png });
    assert.equal(upload.ok, true, `fixture photo upload HTTP ${upload.status}`);
  }
  const [user, other] = users;
  const session = await request("/auth/v1/token?grant_type=password", { key: anonKey, body: { email, password } });
  assert.equal(session.ok, true);
  const proof = await request("/auth/v1/admin/generate_link", { body: { type: "magiclink", email } });
  assert.equal(proof.ok, true);
  const code = proof.data.email_otp;
  assert.match(code, /^\d{6,12}$/);
  const receipt = crypto.randomUUID();
  const confirm = { action: "confirm", email, code, receipt, confirm: true };
  assert.equal((await edge({ ...confirm, confirm: false })).status, 400);
  assert.equal((await edge(confirm)).status, 202);
  let status;
  for (let pass = 0; pass < 60; pass++) {
    status = await edge({ action: "status", receipt });
    if (status.data.state === "complete") break;
    await sleep(250);
  }
  assert.equal(status?.data.state, "complete", "verified deletion completed");
  assert.equal((await request(`/auth/v1/admin/users/${user}`, { method: "GET" })).status, 404);
  assert.equal((await request("/auth/v1/token?grant_type=password", { key: anonKey, body: { email, password } })).ok, false);
  assert.equal((await request("/rest/v1/activities", {
    key: anonKey, token: session.data.access_token, body: { user_id: user, type: "walk", date: new Date().toISOString().slice(0, 10) },
  })).ok, false, "an older JWT cannot insert activities");
  for (const [id, count] of [[user, 0], [other, 1]]) {
    const files = await request(`/storage/v1/object/list/${bucket}`, { body: { prefix: id } });
    const data = await request(`/rest/v1/activities?user_id=eq.${id}`, { method: "GET" });
    assert.equal(files.data.length, count, "only the verified account’s files were removed");
    assert.equal(data.data.length, count, "only the verified account’s Journal was removed");
  }
  assert.equal((await edge(confirm)).data.state, "complete", "the receipt recovers a successful deletion");
  console.log("Account deletion passed with isolated Supabase Auth, Postgres and Storage, without an external backup ledger.");
} finally {
  worker.kill();
  for (const user of users) {
    await request(`/storage/v1/object/${bucket}`, { method: "DELETE", body: { prefixes: [`${user}/proof.png`] } }).catch(() => {});
    await request(`/auth/v1/admin/users/${user}`, { method: "DELETE", body: { should_soft_delete: false } }).catch(() => {});
  }
  await rm(directory, { recursive: true, force: true });
}
