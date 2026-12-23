import { IconLayersLinked } from "@tabler/icons-react";

type ActivitySourceConfig = { label: string; icon?: typeof IconLayersLinked };

export const activitySources: Record<string, ActivitySourceConfig> = {
  cycling_app: { label: "Cycling app", icon: IconLayersLinked },
  polar: { label: "Polar", icon: IconLayersLinked },
  strava: { label: "Strava", icon: IconLayersLinked },
};
