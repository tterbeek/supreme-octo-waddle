export type DeletionStatus = {
  state: "pending" | "complete";
  userId?: string;
  stravaUnconfirmed: boolean;
  polarConnected: boolean;
};
export type DeletionJob = {
  user_id: string;
  requested_at: string;
  lease_token: string;
  providers_done: boolean;
  provider_attempts: number;
};
export type DeletionStep = "provider_ok" | "provider_unconfirmed" | "provider_retry" | "heartbeat" | "retry" | "complete";
export type DeletionRetention = { backupDays: number; logDays: number | null };
type DeletionDependencies = {
  ready: boolean;
  retention: DeletionRetention;
  workerSecret?: string;
  verify: (email: string, code: string) => Promise<string | null>;
  begin: (user: string, hash: string) => Promise<boolean>;
  status: (hash: string) => Promise<DeletionStatus | null>;
  work: (hash?: string) => Promise<void>;
  defer: (work: Promise<void>) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
export const isDeletionUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);

async function digest(input: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input)));
}
export async function deletionReceiptHash(receipt: string) {
  return Array.from(await digest(receipt.toLowerCase()), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function matchesSecret(expected: string | undefined, given: string | null) {
  if (!expected || !given) return false;
  const [a, b] = await Promise.all([digest(expected), digest(given)]);
  return a.reduce((difference, value, index) => difference | value ^ b[index], 0) === 0;
}

export function createAccountDeletionHandler(deps: DeletionDependencies) {
  return async (request: Request): Promise<Response> => {
    const reply = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (request.method !== "POST") return reply(405, { error: "Method not allowed." });
    try {
      const body = await request.json() as Record<string, unknown> | null;
      if (body?.action === "policy") return reply(200, { ...deps.retention, available: deps.ready });
      if (body?.action === "worker") {
        if (!await matchesSecret(deps.workerSecret, request.headers.get("x-deletion-worker"))) {
          return reply(401, { error: "Not authorized." });
        }
        if (!deps.ready) return reply(503, { error: "Deletion service is unavailable." });
        await deps.work();
        return reply(200, { ok: true });
      }
      if (!body || !isDeletionUuid(body.receipt)) return reply(400, { error: "Invalid deletion request." });
      const hash = await deletionReceiptHash(body.receipt);
      if (body.action === "status") {
        const status = await deps.status(hash);
        if (!status) return reply(404, { error: "Deletion request unavailable." });
        if (deps.ready && status.state === "pending") deps.defer(deps.work(hash));
        return reply(200, status);
      }
      if (body.action !== "confirm" || body.confirm !== true || typeof body.email !== "string"
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length > 254
        || typeof body.code !== "string" || !/^\d{6,12}$/.test(body.code)
        || (body.expectedUser !== undefined && !isDeletionUuid(body.expectedUser))) {
        return reply(400, { error: "Enter the email code and confirm deletion." });
      }
      if (!deps.ready) return reply(503, { error: "Online deletion is temporarily unavailable. Contact MoveNotes support for a verified request." });
      // A repeated confirmation with the same receipt succeeds even after Auth
      // has invalidated the code and removed the account.
      const current = await deps.status(hash);
      if (current) {
        if (current.state === "pending") deps.defer(deps.work(hash));
        return reply(200, current);
      }
      const user = await deps.verify(body.email, body.code);
      if (!user || (body.expectedUser && body.expectedUser !== user)) {
        return reply(401, { error: "The code is invalid or expired. Request a new code and try again." });
      }
      if (!await deps.begin(user, hash)) {
        return reply(409, { error: "A deletion is already in progress. Use the original request or contact MoveNotes support." });
      }
      deps.defer(deps.work(hash));
      return reply(202, { state: "pending", stravaUnconfirmed: false, polarConnected: false, userId: user });
    } catch {
      return reply(503, { error: "Could not check the deletion request. Try again shortly." });
    }
  };
}

type FileEntry = { bucket: string; path: string };
type WorkDependencies = {
  ban: (user: string) => Promise<void>;
  revokeStrava: (user: string) => Promise<boolean>;
  progress: (job: DeletionJob, step: DeletionStep) => Promise<void>;
  prepare: (job: DeletionJob) => Promise<void>;
  files: (job: DeletionJob) => Promise<FileEntry[]>;
  remove: (bucket: string, paths: string[]) => Promise<void>;
  deleteAuth: (user: string) => Promise<void>;
};

/** Each phase is safe to repeat after process interruption. */
export async function performAccountDeletion(job: DeletionJob, deps: WorkDependencies) {
  try {
    await deps.ban(job.user_id);
    if (!job.providers_done) {
      const revoked = await deps.revokeStrava(job.user_id).catch(() => false);
      if (!revoked && job.provider_attempts < 4) {
        await deps.progress(job, "provider_retry");
        return;
      }
      await deps.progress(job, revoked ? "provider_ok" : "provider_unconfirmed");
    }
    await deps.prepare(job);
    for (let batch = 0; batch < 6; batch++) {
      await deps.progress(job, "heartbeat");
      const files = await deps.files(job);
      if (!files.length) {
        await deps.deleteAuth(job.user_id);
        await deps.progress(job, "complete");
        return;
      }
      const buckets = new Map<string, string[]>();
      for (const { bucket, path } of files) {
        const paths = buckets.get(bucket) ?? [];
        paths.push(path);
        buckets.set(bucket, paths);
      }
      for (const [bucket, paths] of buckets) await deps.remove(bucket, paths);
    }
    await deps.progress(job, "retry");
  } catch {
    // Credentials, file paths and account identifiers never go to runtime logs.
    await deps.progress(job, "retry").catch(() => {});
  }
}
