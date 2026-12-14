import { WORDMARK } from "../lib/brand";
import { IconChevronRight } from "@tabler/icons-react";

export function PlusMark() {
  return (
    <span aria-hidden="true" className="plus-mark">
      +
    </span>
  );
}

export function PlusWordmark() {
  return (
    <span
      role="img"
      aria-label="MoveNotes Plus"
      className="plus-wordmark tracking-tight"
    >
      <span
        style={{
          fontFamily: WORDMARK.move.family,
          fontWeight: WORDMARK.move.weight,
          color: WORDMARK.move.color,
        }}
      >
        {WORDMARK.move.text}
      </span>
      <span
        className="italic"
        style={{
          fontFamily: WORDMARK.notes.family,
          fontWeight: WORDMARK.notes.weight,
          color: WORDMARK.notes.color,
        }}
      >
        {WORDMARK.notes.text}
      </span>
      <PlusMark />
    </span>
  );
}

export function PlusRow({
  active,
  onClick,
}: {
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="plus-entry" onClick={onClick}>
      <span>
        <PlusWordmark />
        <span className="block text-sm mt-1">
          {active
            ? "Active · Manage membership"
            : "More room for your memories."}
        </span>
      </span>
      <IconChevronRight size={20} aria-hidden="true" />
    </button>
  );
}
