import { describe, expect, it, vi } from "vitest";
import { createAccountDeletionHandler, deletionReceiptHash, performAccountDeletion, type DeletionStatus } from "./accountDeletion";
import { revokeStravaAuthorization } from "./stravaAuthorization";

const user = "d6120500-0000-4000-8000-000000000001";
const other = "d6120500-0000-4000-8000-000000000002";
const receipt = "d6120500-0000-4000-8000-000000000008";
const pending: DeletionStatus = { state: "pending", stravaUnconfirmed: false, polarConnected: false };
const confirm = { action: "confirm", email: "fixture@example.test", code: "12345678", confirm: true, receipt };
const request = (body: Record<string, unknown>, workerSecret?: string) =>
  new Request("https://fixture.invalid/account-deletion", {
    method: "POST",
    body: JSON.stringify(body),
    headers: workerSecret ? { "x-deletion-worker": workerSecret } : undefined,
  });

function server() {
  const deps = {
    ready: true, retention: { backupDays: 0, logDays: 1 }, workerSecret: "fixture-worker-secret",
    verify: vi.fn(async (_email: string, code: string) => code === "12345678" ? user : null),
    begin: vi.fn(async () => true),
    status: vi.fn(async (_hash: string): Promise<DeletionStatus | null> => null),
    work: vi.fn(async () => {}),
    defer: vi.fn(),
  };
  return { deps, handler: createAccountDeletionHandler(deps) };
}

describe("account deletion request", () => {
  it("uses a fresh OTP and explicit confirmation and never authorizes a different signed-in account", async () => {
    const { handler, deps } = server();
    expect((await handler(request({ ...confirm, confirm: false }))).status).toBe(400);
    expect((await handler(request({ ...confirm, code: "11111111" }))).status).toBe(401);
    expect((await handler(request({ ...confirm, expectedUser: other, userId: other }))).status).toBe(401);
    expect(deps.begin).not.toHaveBeenCalled();
    const response = await handler(request({ ...confirm, userId: other }));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ...pending, userId: user });
    expect(deps.begin).toHaveBeenCalledExactlyOnceWith(user, await deletionReceiptHash(receipt));
  });

  it("allows a receipt to recover a response after the code is consumed or Auth is gone", async () => {
    const { handler, deps } = server();
    deps.status.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, state: "complete" });
    expect(await (await handler(request(confirm))).json()).toEqual(pending);
    expect(await (await handler(request({ action: "status", receipt }))).json()).toEqual({ ...pending, state: "complete" });
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.begin).not.toHaveBeenCalled();
    expect(deps.work).toHaveBeenCalledTimes(1);
  });

  it("requires a trusted worker credential for background processing", async () => {
    const { handler, deps } = server();
    expect((await handler(request({ action: "worker" }, "wrong-secret"))).status).toBe(401);
    expect(deps.work).not.toHaveBeenCalled();
    expect((await handler(request({ action: "worker" }, deps.workerSecret))).status).toBe(200);
    expect(deps.work).toHaveBeenCalledOnce();
  });
});

const job = { user_id: user, requested_at: "2026-12-05T00:00:00Z", lease_token: receipt, providers_done: false, provider_attempts: 0 };
function worker() {
  const deps = {
    ban: vi.fn(async () => {}), revokeStrava: vi.fn(async () => true),
    progress: vi.fn(async () => {}), prepare: vi.fn(async () => {}),
    files: vi.fn(async (): Promise<{ bucket: string; path: string }[]> => []),
    remove: vi.fn(async () => {}), deleteAuth: vi.fn(async () => {}),
  };
  return deps;
}

it("doesn't delete Auth before account closure, verified storage removal, and cleanup, then resumes after a failure", async () => {
  const deps = worker();
  deps.files.mockResolvedValueOnce([{ bucket: "notes", path: "fixture/photo" }]).mockResolvedValueOnce([{ bucket: "notes", path: "fixture/photo" }]);
  deps.remove.mockRejectedValueOnce(Error("transient storage failure"));
  await performAccountDeletion(job, deps);
  expect(deps.progress).toHaveBeenLastCalledWith(job, "retry");
  expect(deps.deleteAuth).not.toHaveBeenCalled();
  const recovered = { ...job, providers_done: true };
  await performAccountDeletion(recovered, deps);
  expect(deps.ban).toHaveBeenCalledBefore(deps.prepare);
  expect(deps.prepare).toHaveBeenCalledBefore(deps.deleteAuth);
  expect(deps.remove).toHaveBeenCalledBefore(deps.deleteAuth);
  expect(deps.revokeStrava).toHaveBeenCalledTimes(1);
  expect(deps.deleteAuth).toHaveBeenCalledExactlyOnceWith(user);
  expect(deps.progress).toHaveBeenLastCalledWith(recovered, "complete");
});

it("retries failed provider revocation and ultimately deletes live data with an explicit unconfirmed result", async () => {
  const deps = worker();
  deps.revokeStrava.mockResolvedValue(false);
  await performAccountDeletion(job, deps);
  expect(deps.progress).toHaveBeenLastCalledWith(job, "provider_retry");
  expect(deps.deleteAuth).not.toHaveBeenCalled();
  const finalAttempt = { ...job, provider_attempts: 4 };
  await performAccountDeletion(finalAttempt, deps);
  expect(deps.progress).toHaveBeenCalledWith(finalAttempt, "provider_unconfirmed");
  expect(deps.progress).toHaveBeenLastCalledWith(finalAttempt, "complete");
});

it("saves rotated Strava credentials before retrying deauthorization", async () => {
  const request = vi.fn<typeof fetch>();
  request.mockResolvedValueOnce(new Response("", { status: 401 }))
    .mockResolvedValueOnce(Response.json({ access_token: "rotated", refresh_token: "rotated-refresh", expires_at: 1700000000 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const onRefresh = vi.fn(async () => {});
  expect(await revokeStravaAuthorization({ access_token: "old", refresh_token: "old-refresh" },
    { id: "fixture", secret: "fixture" }, onRefresh, request)).toBe(true);
  expect(onRefresh).toHaveBeenCalledOnce();
  expect((request.mock.calls[2][1]?.body as URLSearchParams).get("access_token")).toBe("rotated");
});
