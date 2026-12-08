import { expect, it } from "vitest";
import { mergeJournalRows, reconcileJournalKeys } from "./journalPagination";

it("reconciles an insertion or deletion without discarding the loaded tail", () => {
  expect(reconcileJournalKeys(["new", "a"], ["a", "b", "c"])).toEqual(["new", "a", "b", "c"]);
  expect(reconcileJournalKeys(["a", "c"], ["a", "b", "c", "d"])).toEqual(["a", "c", "d"]);
  expect(reconcileJournalKeys(["new"], ["a", "b"])).toBeNull();
});

it("deduplicates overlap using both kind and ID", () => {
  const activity = { id: "one", entry_kind: "activity" };
  const entry = { id: "one", entry_kind: "journal_entry" };
  expect(mergeJournalRows([activity], [activity, entry])).toEqual([activity, entry]);
});
