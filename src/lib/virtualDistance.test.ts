import { describe, expect, it } from "vitest";
import {
  formatMoveMilesEquivalent,
  formatMoveMilesCount,
  formatWholeMoveMilesEquivalent,
  moveMilesToVirtualKm,
  virtualKmToMoveMiles,
} from "./virtualDistance";

describe("MoveMarks conversion and display", () => {
  it("converts between MoveMarks and the existing virtual kilometre unit", () => {
    expect(virtualKmToMoveMiles(10)).toBeCloseTo(6.213711922, 8);
    expect(moveMilesToVirtualKm(10)).toBe(16.09344);
  });

  it("changes preferred-unit display without changing the canonical amount", () => {
    expect(formatMoveMilesEquivalent(16.09344, "metric")).toBe("16.1 km");
    expect(formatMoveMilesEquivalent(16.09344, "imperial")).toBe("10 mi");
  });

  it("formats activity-card MoveMarks in the viewer's preferred distance unit", () => {
    expect(formatMoveMilesCount(10, "metric")).toBe("16 km");
    expect(formatMoveMilesCount(10.49, "imperial")).toBe("10 mi");
    expect(formatMoveMilesCount(10.5, "imperial")).toBe("11 mi");
  });

  it("rounds the displayed Direction total after converting to preferred units", () => {
    const total = 16.8;
    expect(formatWholeMoveMilesEquivalent(total, "metric")).toBe("17 km");
    expect(formatWholeMoveMilesEquivalent(total, "imperial")).toBe("10 mi");
  });
});
