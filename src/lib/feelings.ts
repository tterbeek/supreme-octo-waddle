export type FeelingDuring = "sad" | "neutral" | "smile" | "happy";

export function mapLegacyFeeling(feeling: unknown): FeelingDuring | null {
  if (typeof feeling !== "number" || !Number.isFinite(feeling)) return null;

  switch (Math.trunc(feeling)) {
    case 1:
      return "sad";
    case 2:
      return "neutral";
    case 3:
      return "smile";
    case 4:
      return "happy";
    default:
      return null;
  }
}

export function mapFeelingDuringToLegacyValue(feeling: FeelingDuring | null): number | null {
  switch (feeling) {
    case "sad":
      return 1;
    case "neutral":
      return 2;
    case "smile":
      return 3;
    case "happy":
      return 4;
    default:
      return null;
  }
}

export function resolveFeelingDuring(activity: { feeling?: unknown; feeling_during?: unknown }): FeelingDuring | null {
  const value = activity.feeling_during;
  if (value === "sad" || value === "neutral" || value === "smile" || value === "happy") return value;
  return mapLegacyFeeling(activity.feeling);
}
