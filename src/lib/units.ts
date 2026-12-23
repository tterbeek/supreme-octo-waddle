export type UnitSystem = "metric" | "imperial";

export function kmToMiles(km: number): number {
  return km * 0.621371;
}

export function milesToKm(mi: number): number {
  return mi / 0.621371;
}

export function formatDistance(km: number, unit: UnitSystem, decimals: 0 | 1 = 0) {
  const distance = unit === "imperial" ? kmToMiles(km) : km;
  const value = distance.toFixed(decimals).replace(/\.0$/, "");
  return `${value} ${unit === "imperial" ? "mi" : "km"}`;
}

export function roundDurationMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes < 0) return 0;
  return minutes > 0 ? Math.max(1, Math.round(minutes)) : 0;
}

export function formatDurationMinutes(minutes: number): string {
  const rounded = roundDurationMinutes(minutes);
  if (rounded < 60) {
    return `${rounded}min`;
  }

  const hours = Math.floor(rounded / 60);
  const remainingMinutes = rounded % 60;

  if (remainingMinutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h${remainingMinutes}min`;
}
