import { describe, expect, it } from "vitest";
import { activityStartDraft, emptyActivityStart, parseActivityStart } from "./activityStart";

describe("Optional recorded start", () => {
  it("preserves exact timestamps and coordinates unless explicitly changed", () => {
    const historical = { started_at: "2024-12-17T05:30:57.345Z", weather_start_lat: 50.851, weather_start_lon: 4.355 };
    expect(parseActivityStart(activityStartDraft(historical), historical)).toEqual({});
    expect(parseActivityStart(emptyActivityStart)).toEqual({});
  });

  it("can distinguish the two local times during an autumn clock change", () => {
    const draft = { ...emptyActivityStart, time: "2024-10-27T02:30" };
    expect(parseActivityStart({ ...draft, offset: "+02:00" }).started_at).toBe("2024-10-27T00:30:00.000Z");
    expect(parseActivityStart({ ...draft, offset: "+01:00" }).started_at).toBe("2024-10-27T01:30:00.000Z");
  });

  it("requires a real coordinate pair and keeps valid zeroes", () => {
    expect(parseActivityStart({ ...emptyActivityStart, latitude: "0", longitude: "0" }))
      .toEqual({ weather_start_is_gps: false, weather_start_lat: 0, weather_start_lon: 0 });
    expect(() => parseActivityStart({ ...emptyActivityStart, latitude: "0" })).toThrow("both coordinates");
    expect(() => parseActivityStart({ ...emptyActivityStart, offset: "+01:00" })).toThrow("with the start time");
  });
});
