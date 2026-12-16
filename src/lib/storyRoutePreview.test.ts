import { describe, expect, it } from "vitest";
import { encodeRoute } from "../../supabase/functions/_shared/activityRoute";
import { isAlongVisibleRoute, storyRoutePreview } from "./storyRoutePreview";

describe("Story route preview", () => {
  it("uses a single basemap camera and keeps the trace inside its padded viewport", () => {
    const route = encodeRoute([[50.8, 4.4], [50.81, 4.4], [50.81, 4.42]]);
    const preview = storyRoutePreview(route, "pk.fixture");
    expect(preview?.image).toMatch(/\/static\/[\d.,-]+\/640x360@2x\?/);
    const coordinates = [...preview!.path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)];
    expect(coordinates).toHaveLength(3);
    for (const [, x, y] of coordinates) {
      expect(Number(x)).toBeGreaterThanOrEqual(34);
      expect(Number(x)).toBeLessThanOrEqual(606);
      expect(Number(y)).toBeGreaterThanOrEqual(34);
      expect(Number(y)).toBeLessThanOrEqual(326);
    }
    expect(Number(coordinates[0][2])).toBeGreaterThan(Number(coordinates[1][2]));
  });

  it("preserves route gaps and only accepts a photo close to a visible segment", () => {
    const parts: [number, number][][] = [
      [[50.83, 4.43], [50.84, 4.44]],
      [[50.85, 4.45], [50.86, 4.46]],
    ];
    expect(storyRoutePreview(null, "pk.fixture", "mapbox/outdoors-v12", parts)?.path.match(/M/g)).toHaveLength(2);
    expect(isAlongVisibleRoute([50.835, 4.435], parts)).toBe(true);
    expect(isAlongVisibleRoute([50.845, 4.445], parts)).toBe(false);
  });

  it("falls back for invalid routes and routes crossing the antimeridian", () => {
    expect(storyRoutePreview(null, "pk.fixture")).toBeNull();
    expect(storyRoutePreview(encodeRoute([[10, 179], [10, -179]]), "pk.fixture")).toBeNull();
  });
});
