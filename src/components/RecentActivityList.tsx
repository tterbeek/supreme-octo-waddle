import RecentActivityCard from "./RecentActivityCard";
import type { UnitSystem } from "../lib/units";

type RecentActivityListProps = {
  activities: any[];
  signedNoteThumbs: Record<string, string>;
  unitSystem: UnitSystem;
  lightboxOpen: boolean;
  tooltipVisibleIndex: number | null;
  onTooltipClose: () => void;
  onEdit: (activity: any) => void;
  onOpenGallery: (activity: any) => void;
};

export default function RecentActivityList({
  activities,
  signedNoteThumbs,
  unitSystem,
  lightboxOpen,
  tooltipVisibleIndex,
  onTooltipClose,
  onEdit,
  onOpenGallery,
}: RecentActivityListProps) {
  return (
    <div className="flex flex-col gap-3 mt-2">
      {activities.map((a, idx) => {
        const showAfterLogTooltip = tooltipVisibleIndex === idx;
        return (
          <RecentActivityCard
            key={a.id}
            activity={a}
            signedNoteThumbs={signedNoteThumbs}
            onEdit={(activity) => onEdit(activity)}
            unitSystem={unitSystem}
            tooltipVisible={showAfterLogTooltip}
            onTooltipClose={onTooltipClose}
            onOpenGallery={onOpenGallery}
            disableSwipe={lightboxOpen}
          />
        );
      })}
    </div>
  );
}
