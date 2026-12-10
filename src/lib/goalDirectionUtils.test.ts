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
  name: "Weekly MoveMarks",
  activity_type: "any",
  metric: "move_miles",
  period: "week",
  target: 32.18688,
  current_value: 16.09344,
  unit: "km",
  progress_ratio: 0.5,
  comparison_pct: null,
};

describe("MoveMarks Direction labels", () => {
  it("rounds the target and progress in the preferred distance unit", () => {
    expect(formatTargetValue(moveMilesGoal, "metric")).toBe("32 km");
    expect(formatTargetValue(moveMilesGoal, "imperial")).toBe("20 mi");
    expect(formatProgressValue(moveMilesGoal, "metric")).toBe("16 km");
    expect(formatProgressValue(moveMilesGoal, "imperial")).toBe("10 mi");
  });

  it("keeps MoveMarks visible in Direction progress and target summaries", () => {
    const group = { activity_type: "any" as const, period: "week" as const, goals: [moveMilesGoal] };
    expect(formatDirectionSentence(group, "metric")).toContain("MoveMarks");
    expect(formatSoFarSummary(group, "metric")).toBe("So far: MoveMarks · 16 km");
  });
});
