import { describe, expect, it } from "vitest";
import {
  formatMoveMilesEquivalent,
  formatMoveMilesCount,
  moveMilesToVirtualKm,
  virtualKmToMoveMiles,
} from "./virtualDistance";

describe("MoveMiles conversion and display", () => {
  it("converts between MoveMiles and the existing virtual kilometre unit", () => {
    expect(virtualKmToMoveMiles(10)).toBeCloseTo(6.213711922, 8);
    expect(moveMilesToVirtualKm(10)).toBe(16.09344);
  });

  it("changes preferred-unit display without changing the canonical amount", () => {
    expect(formatMoveMilesEquivalent(16.09344, "metric")).toBe("16.1 km");
    expect(formatMoveMilesEquivalent(16.09344, "imperial")).toBe("10 mi");
  });

  it("formats activity-card MoveMiles in the viewer's preferred distance unit", () => {
    expect(formatMoveMilesCount(10, "metric")).toBe("16.1 km");
    expect(formatMoveMilesCount(10, "imperial")).toBe("10 mi");
  });
});
