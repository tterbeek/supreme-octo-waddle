import { describe, expect, it, vi } from "vitest";
import { encodeRoute } from "./activityRoute";
import { handleExternalActivityImport, parseExternalActivity } from "./externalActivityImport";

const minimal = { version: 1, externalId: "completed-ride:1", date: "2026-12-23" };
describe("external activity import payload", () => {
  it("preserves zero values, maps an indoor ride and leaves ownership to the grant", () => {
    expect(parseExternalActivity({ ...minimal, type: "indoor_cycling", distanceKm: 0, durationMinutes: 45, userId: "ignored" }))
      .toEqual({ p_external_id: minimal.externalId, p_type: "ride", p_date: minimal.date, p_started_at: null,
        p_title: null, p_distance_km: 0, p_duration_min: 45, p_route: null });
    expect(parseExternalActivity(minimal).p_type).toBeNull();
    expect(parseExternalActivity({ ...minimal, type: "constructor" }).p_type).toBe("other");
  });

  it("uses the supplied offset and validates routes without lookup requests", () => {
    const route = encodeRoute([[50.85, 4.35], [50.86, 4.36]]);
    expect(parseExternalActivity({ ...minimal, startedAt: "2026-12-23T00:15:00+01:00", routePolyline: route }))
      .toMatchObject({ p_started_at: "2026-12-23T00:15:00+01:00", p_route: route });
    expect(() => parseExternalActivity({ ...minimal, startedAt: "2026-12-23T00:15:00" })).toThrow("offset timestamp");
    expect(() => parseExternalActivity({ ...minimal, routePolyline: "invalid" })).toThrow("routePolyline");
  });

  it("rejects malformed dates, measurements and unstable identifiers", () => {
    expect(() => parseExternalActivity({ ...minimal, date: "2026-02-31" })).toThrow("valid YYYY-MM-DD");
    expect(() => parseExternalActivity({ ...minimal, distanceKm: -1 })).toThrow("distanceKm");
    expect(() => parseExternalActivity({ ...minimal, externalId: "" })).toThrow("externalId");
    expect(() => parseExternalActivity({ ...minimal, version: 2 })).toThrow("version");
  });
});

describe("external activity import HTTP contract", () => {
  const token = "mn_imp_" + "a".repeat(64);
  const request = (body: string, authorization = `Bearer ${token}`) => new Request("https://example.test/functions/v1/external-activity-import", {
    method: "POST", headers: { authorization, "content-type": "application/json" }, body,
  });

  it("uses the connection key and preserves the stable identity on retries", async () => {
    const save = vi.fn()
      .mockResolvedValueOnce({ status: "created", activityId: "activity-id" })
      .mockResolvedValueOnce({ status: "duplicate", activityId: "activity-id" });
    const first = await handleExternalActivityImport(request(JSON.stringify(minimal)), save);
    const retry = await handleExternalActivityImport(request(JSON.stringify(minimal)), save);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ status: "duplicate", activityId: "activity-id" });
    expect(save).toHaveBeenCalledWith(token, expect.objectContaining({ p_external_id: minimal.externalId }));
  });

  it("rejects bad credentials and oversized requests before writing and reports tombstones", async () => {
    const save = vi.fn().mockResolvedValue({ status: "deleted" });
    expect((await handleExternalActivityImport(request("{}", "Bearer wrong"), save)).status).toBe(401);
    expect((await handleExternalActivityImport(request("a".repeat(16_385)), save)).status).toBe(413);
    expect(save).not.toHaveBeenCalled();
    expect((await handleExternalActivityImport(request(JSON.stringify(minimal)), save)).status).toBe(410);
  });
});
