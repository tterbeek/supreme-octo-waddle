import RecentActivityCard from "./RecentActivityCard";
import type { UnitSystem } from "../lib/units";

type RecentActivityListProps = {
  activities: any[];
  signedNoteThumbs: Record<string, string>;
  unitSystem: UnitSystem;
  lightboxOpen: boolean;
  onEdit: (activity: any) => void;
  onOpenGallery: (activity: any) => void;
};

export default function RecentActivityList({
  activities,
  signedNoteThumbs,
  unitSystem,
  lightboxOpen,
  onEdit,
  onOpenGallery,
}: RecentActivityListProps) {
  return (
    <div className="flex flex-col gap-3 mt-2">
      {activities.map((a) => {
        return (
          <RecentActivityCard
            key={a.id}
            activity={a}
            signedNoteThumbs={signedNoteThumbs}
            onEdit={(activity) => onEdit(activity)}
            unitSystem={unitSystem}
            onOpenGallery={onOpenGallery}
            disableSwipe={lightboxOpen}
          />
        );
      })}
    </div>
  );
}
