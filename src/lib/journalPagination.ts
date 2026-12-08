type FeedEntry = { id: string; entry_kind?: string };

export const journalRowKey = (row: FeedEntry) => `${row.entry_kind ?? "activity"}:${row.id}`;

export function mergeJournalRows<T extends FeedEntry>(head: T[], tail: T[]): T[] {
  const keys = new Set<string>();
  return [...head, ...tail].filter(row => {
    const key = journalRowKey(row);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

/** A refreshed head is authoritative up to its last overlap with the old window. */
export function reconcileJournalKeys(head: string[], previous: string[]): string[] | null {
  const known = new Set(head);
  let boundary = previous.length - 1;
  while (boundary >= 0 && !known.has(previous[boundary])) boundary--;
  if (boundary < 0) return null;
  return [...head, ...previous.slice(boundary + 1).filter(key => !known.has(key))];
}
