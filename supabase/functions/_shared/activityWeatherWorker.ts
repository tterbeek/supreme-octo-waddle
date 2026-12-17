import type { WeatherInput, WeatherProvider, WeatherSnapshot } from "./activityWeather.ts";

type Claim = WeatherInput & { ticket: string; id: string; fingerprint: string; key: string };
export type WeatherQueue = {
  fill: () => Promise<void>;
  claim: (budget: number) => Promise<Claim | { cached: true } | null>;
  finish: (claim: Claim, result: "estimated" | "unavailable" | "retry", snapshot: WeatherSnapshot | null) => Promise<void>;
};

export async function processActivityWeather(queue: WeatherQueue, provider: WeatherProvider, dailyBudget: number) {
  if (!Number.isInteger(dailyBudget) || dailyBudget <= 0) return 0;
  await queue.fill();
  let requests = 0;
  for (let index = 0; index < 8; index++) {
    const claim = await queue.claim(dailyBudget);
    if (!claim) break;
    if ("cached" in claim) continue;
    const { lat, lon, hour } = claim;
    let snapshot: WeatherSnapshot | null;
    requests++;
    try {
      snapshot = await provider({ lat, lon, hour });
    } catch {
      await queue.finish(claim, "retry", null);
      continue;
    }
    await queue.finish(claim, snapshot ? "estimated" : "unavailable", snapshot);
  }
  return requests;
}
