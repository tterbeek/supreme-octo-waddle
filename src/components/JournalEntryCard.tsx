import AddToStoryIcon from "../features/stories/AddToStoryIcon";
import { MoreHorizontal } from "lucide-react";
import { useStoryActions } from "../features/stories/storyActions";
type JournalEntryCardProps = {
  entry: any;
  onClick?: () => void;
};

export default function JournalEntryCard({ entry, onClick }: JournalEntryCardProps) {
  const addToStory = useStoryActions();
  const isTinyTweakReflection = entry.entry_type === "tiny_tweak_reflection";
  const isJournalNote = entry.entry_type === "journal_note";
  const label = isTinyTweakReflection ? "Tiny tweak" : "Journal entry";
  const metadata = (() => {
    if (!entry.metadata) return null;
    if (typeof entry.metadata === "object") return entry.metadata;
    if (typeof entry.metadata === "string") {
      try {
        const parsed = JSON.parse(entry.metadata);
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  })();
  const tweakText =
    metadata?.tiny_tweak_text || metadata?.tweak_text || metadata?.tweakText || null;
  const bodyText = entry.entry_text ?? entry.text ?? "";
  const cardClassName =
    "relative rounded-xl p-5 bg-warm-100 border border-warm-200 text-left w-full mx-auto max-w-md sm:max-w-lg md:max-w-2xl lg:max-w-3xl sm:p-6 md:p-7";
  const reflectionClassName =
    "text-[15px] md:text-[17px] text-movenotes-text/80 font-[DMSerifDisplay] italic leading-snug whitespace-pre-line";
  const noteClassName =
    "text-[15px] md:text-[17px] text-movenotes-text/80 font-[DMSerifDisplay] italic leading-snug whitespace-pre-line max-w-xs sm:max-w-sm md:max-w-md";
  const tweakContextClassName =
    "text-[14px] md:text-[16px] text-movenotes-text/70 leading-snug";

  const content = (
    <>
      <div className="text-[12px] md:text-[13px] uppercase tracking-[0.16em] text-movenotes-text/90 mb-1">
        <span>{label}</span>
        {isTinyTweakReflection && (
          <span className="text-movenotes-text/60"> · Reflection</span>
        )}
      </div>
      {isTinyTweakReflection && (
        <p className={`${tweakContextClassName} mb-3`}>
          {tweakText || "(Tweak not available)"}
        </p>
      )}
      {bodyText && (
        <p
          className={`${isTinyTweakReflection ? "mt-0" : "mt-2"} ${
            isTinyTweakReflection ? reflectionClassName : noteClassName
          }`}
        >
          {isTinyTweakReflection ? `"${bodyText}"` : bodyText}
        </p>
      )}
    </>
  );

  if (isJournalNote && onClick) {
    return (
      <div className="relative">
        <button type="button" onClick={onClick} className={`${cardClassName} block text-left ${addToStory ? "pr-14" : ""}`}>
          {content}
        </button>
        {addToStory && typeof entry.id === "string" && <details className="absolute right-2 top-2">
          <summary className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full" aria-label="Journal entry actions">
            <MoreHorizontal size={18} aria-hidden />
          </summary>
          <button type="button" className="absolute right-0 z-10 min-h-11 whitespace-nowrap rounded-lg border border-movenotes-border bg-movenotes-surface px-3 text-sm shadow"
            onClick={event => {
              const menu = event.currentTarget.closest("details");
              menu?.removeAttribute("open");
              menu?.querySelector("summary")?.focus();
              addToStory({ kind: "journal", source_id: entry.id });
            }}><AddToStoryIcon />Add to Story</button>
        </details>}
      </div>
    );
  }

  return <div className={cardClassName}>{content}</div>;
}
