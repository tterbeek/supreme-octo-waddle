import { describe, expect, it } from "vitest";
import { observationLimit, savedHistoryIds, storyObservations, type ObservationActivity } from "./storyObservations";
import type { StoryReference } from "./storyService";

const row = (index: number, patch: Partial<ObservationActivity> = {}) => ({
  activity: {
    id: String(index), type: "walk", date: `2024-12-${String(index + 1).padStart(2, "0")}`,
    distance_km: 5, duration_min: 60, effort: null, notes: null, feeling_during: null, feeling_after: null, ...patch,
  },
  reference: { kind: "activity", source_id: String(index) } as StoryReference,
});

describe("selective Story details", () => {
  it("allows none and uses ceilings, never targets", () => {
    expect(storyObservations(Array.from({ length: 5 }, (_, i) => row(i)))).toEqual([]);
    const outings = Array.from({ length: 5 }, (_, i) => row(i,
      i < 4 ? { feeling_during: "sad", feeling_after: "spark" } : {}));
    expect(storyObservations(outings)).toHaveLength(1);
    expect(storyObservations(outings, [], true)).toEqual([]);
    expect([0, 5, 6, 10, 11, 25].map(observationLimit)).toEqual([0, 1, 2, 2, 3, 3]);
  });

  it("requires eight earlier comparable ratings and never fills in a default", () => {
    const current = row(10, { effort: 2 });
    const earlier = Array.from({ length: 8 }, (_, i) => row(i, { effort: 4 }));
    expect(storyObservations([...earlier.slice(0, 7), row(8, { effort: 3 }), current])).toEqual([]);
    const [detail] = storyObservations([...earlier, row(9, { type: "run", effort: 5 }), current]);
    expect(detail.text).toContain("8 similar earlier activities");
    expect(detail.choice.scope).toBe("story");
    current.reference.presentation = { observation: detail.choice };
    expect(storyObservations([...earlier, current], [], true)).toHaveLength(1);
    expect(storyObservations([...earlier.slice(1), current], [], true)).toEqual([]);
  });

  it("keeps explicitly chosen history separate and drops it when evidence is unavailable or dismissed", () => {
    const current = row(10, { effort: 1 });
    const history = Array.from({ length: 8 }, (_, i) => row(i, { effort: 4 }).activity);
    expect(storyObservations([current])).toEqual([]);
    const [detail] = storyObservations([current], history);
    expect(detail.choice.scope).toBe("history");
    current.reference.presentation = { observation: detail.choice };
    expect(savedHistoryIds([current.reference])).toHaveLength(8);
    expect(storyObservations([current], history, true)).toHaveLength(1);
    expect(storyObservations([current], history.slice(1), true)).toEqual([]);
    current.reference.presentation.dismissedObservations = ["effort"];
    expect(savedHistoryIds([current.reference])).toEqual([]);
    expect(storyObservations([current], history)).toEqual([]);
  });

  it("preserves the recorded stages and avoids repeating the original note", () => {
    const current = row(1, { feeling_during: "sad", feeling_after: "happy" });
    expect(storyObservations([current])[0].text).toBe("You marked “Struggling” during the activity and “Good” afterwards.");
    expect(storyObservations([row(1, { ...current.activity, notes: "Struggling all morning, but then I found a rhythm." })])).toEqual([]);
    expect(storyObservations([row(1, { feeling_after: "spark" })])).toEqual([]);
  });
  it("only mentions explicitly linked gear and scopes a long gap to the selected Story", () => {
    const activity_equipment = [{ equipment: { id: "gear", name: "My touring bike" } }];
    const latest = row(9, { activity_equipment });
    const first = row(0, { date: "2024-07-01", activity_equipment });
    const [detail] = storyObservations([first, latest]);
    expect(detail.text).toContain("after its previous outing in this Story");
    expect(storyObservations([first, row(5, { activity_equipment }), latest]).map(item => item.id)).not.toContain(latest.activity.id);
    expect(storyObservations([latest])).toEqual([]);
  });

});
