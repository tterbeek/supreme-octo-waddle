import { decodeRoute, encodeRoute } from "./activityRoute.ts";

const activityTypes = new Set(["run", "ride", "walk", "strength", "yoga", "dance", "hike", "swim", "meditation", "other"]);
const typeAliases = new Map([["cycling", "ride"], ["bike", "ride"], ["indoor_cycling", "ride"], ["virtual_ride", "ride"]]);

function amount(value: unknown, limit: number, label: string) {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > limit) {
    throw new Error(`${label} is outside the supported range.`);
  }
  return value;
}

function isDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date && !date.startsWith("0000");
}

export function parseExternalActivity(value: unknown) {
  if (value == null || typeof value !== "object" || Array.isArray(value)) throw new Error("Send one activity object.");
  const input = value as Record<string, unknown>;
  if (input.version !== 1) throw new Error("The activity version must be 1.");
  const externalId = input.externalId;
  if (typeof externalId !== "string" || !/^[a-zA-Z0-9._:/-]{1,128}$/.test(externalId)) throw new Error("A stable externalId is required.");
  const date = input.date;
  if (typeof date !== "string" || !isDate(date)) throw new Error("date must be a valid YYYY-MM-DD.");
  const startedAt = input.startedAt;
  if (startedAt != null && (typeof startedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(startedAt)
    || !isDate(startedAt.slice(0, 10)) || !Number.isFinite(Date.parse(startedAt)) || startedAt.slice(0, 10) !== date
    || Number(startedAt.slice(11, 13)) >= 24)) {
    throw new Error("startedAt must be an offset timestamp on the supplied local date.");
  }
  const suppliedType = input.type;
  if (suppliedType != null && (typeof suppliedType !== "string" || !/^[a-z_]{1,40}$/.test(suppliedType))) {
    throw new Error("type must be a lowercase activity identifier.");
  }
  const type = typeof suppliedType === "string"
    ? activityTypes.has(suppliedType) ? suppliedType : typeAliases.get(suppliedType) ?? "other"
    : null;
  const title = input.title;
  if (title != null && (typeof title !== "string" || title.length > 120 || /[\u0000-\u001f]/.test(title))) {
    throw new Error("title must be at most 120 characters.");
  }
  const route = input.routePolyline;
  let normalizedRoute: string | null = null;
  if (route != null) {
    if (typeof route !== "string" || route.length > 5_000) throw new Error("routePolyline must be a bounded encoded polyline.");
    normalizedRoute = encodeRoute(decodeRoute(route));
    if (!normalizedRoute) throw new Error("routePolyline must contain at least two valid distinct points.");
  }
  return {
    p_external_id: externalId, p_type: type, p_date: date, p_started_at: startedAt ?? null,
    p_title: typeof title === "string" ? title.trim() || null : null,
    p_distance_km: amount(input.distanceKm, 5_000, "distanceKm"),
    p_duration_min: amount(input.durationMinutes, 10_080, "durationMinutes"),
    p_route: normalizedRoute,
  };
}

const maxBodyBytes = 16_384;
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type ImportResult = { status: "created" | "duplicate"; activityId: string } | { status: "unauthorized" | "deleted" };

export async function handleExternalActivityImport(
  request: Request,
  save: (token: string, activity: ReturnType<typeof parseExternalActivity>) => Promise<ImportResult>,
) {
  if (request.method !== "POST") return reply(405, { error: "Use POST." });
  const auth = request.headers.get("authorization")?.match(/^Bearer (mn_imp_[0-9a-f]{64})$/i);
  if (!auth) return reply(401, { error: "A valid external import key is required." });
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply(415, { error: "Send application/json." });
  }

  let activity: ReturnType<typeof parseExternalActivity>;
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply(400, { error: "Send one activity object." });
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    let bytes = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > maxBodyBytes) {
        void reader.cancel().catch(() => undefined);
        return reply(413, { error: "The activity request is too large." });
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    let value;
    try { value = JSON.parse(text); } catch { return reply(400, { error: "Send valid JSON." }); }
    activity = parseExternalActivity(value);
  } catch (problem) {
    return reply(400, { error: problem instanceof Error ? problem.message : "The activity was invalid." });
  }

  try {
    const result = await save(auth[1], activity);
    if (result.status === "unauthorized") return reply(401, { error: "The import key is invalid, revoked or expired." });
    if (result.status === "deleted") return reply(410, result);
    return reply(result.status === "created" ? 201 : 200, result);
  } catch {
    return reply(503, { error: "Could not import the activity. Retry with the same externalId." });
  }
}
