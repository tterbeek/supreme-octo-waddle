import { describe, expect, it } from "vitest";
import type { GoalStat } from "../hooks/useGoalTrackingStats";
import {
  formatDirectionSentence,
  formatProgressValue,
  formatSoFarSummary,
  formatTargetValue,
} from "./goalDirectionUtils";

const moveMilesGoal: GoalStat = {
  goal_id: "move-miles-fixture",
  name: "Weekly MoveMiles",
  activity_type: "any",
  metric: "move_miles",
  period: "week",
  target: 32.18688,
  current_value: 16.09344,
  unit: "km",
  progress_ratio: 0.5,
  comparison_pct: null,
};

describe("MoveMiles Direction labels", () => {
  it("renders the same canonical target in the preferred distance unit", () => {
    expect(formatTargetValue(moveMilesGoal, "metric")).toBe("32.2 km");
    expect(formatTargetValue(moveMilesGoal, "imperial")).toBe("20 mi");
    expect(formatProgressValue(moveMilesGoal, "metric")).toBe("16.1 km");
    expect(formatProgressValue(moveMilesGoal, "imperial")).toBe("10 mi");
  });

  it("keeps MoveMiles visible in Direction progress and target summaries", () => {
    const group = { activity_type: "any" as const, period: "week" as const, goals: [moveMilesGoal] };
    expect(formatDirectionSentence(group, "metric")).toContain("MoveMiles");
    expect(formatSoFarSummary(group, "metric")).toBe("So far: MoveMiles · 16.1 km");
  });
});
