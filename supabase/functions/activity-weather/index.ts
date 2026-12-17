import { createClient } from "npm:@supabase/supabase-js@2";
import { fakeWeatherProvider, openWeatherProvider } from "../_shared/activityWeather.ts";
import { processActivityWeather, type WeatherQueue } from "../_shared/activityWeatherWorker.ts";

function matchesCredential(actual: string, expected: string) {
  const encoder = new TextEncoder();
  const a = encoder.encode(actual);
  const b = encoder.encode(expected);
  if (a.length !== b.length) return false;
  let different = 0;
  for (let index = 0; index < b.length; index++) different |= a[index] ^ b[index];
  return different === 0;
}

Deno.serve(async request => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const expected = Deno.env.get("ACTIVITY_WEATHER_SECRET");
  const actual = request.headers.get("Authorization");
  if (!expected || !actual || !matchesCredential(actual, `Bearer ${expected}`)) {
    return new Response(null, { status: 401 });
  }
  const mode = Deno.env.get("ACTIVITY_WEATHER_PROVIDER");
  const key = Deno.env.get("OPENWEATHER_API_KEY");
  const provider = mode === "fixture" ? fakeWeatherProvider : mode === "openweather" && key ? openWeatherProvider(key) : null;
  const budget = Math.min(1000, Number(Deno.env.get("ACTIVITY_WEATHER_DAILY_BUDGET") || 0));
  if (!provider || !Number.isInteger(budget) || budget <= 0) return new Response(null, { status: 204 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const queue: WeatherQueue = {
    fill: async () => {
      const { error } = await db.rpc("activity_weather_fill");
      if (error) throw Error("Weather queue fill failed");
    },
    claim: async limit => {
      const { data, error } = await db.rpc("activity_weather_claim", { p_budget: limit });
      if (error) throw Error("Weather queue claim failed");
      return data;
    },
    finish: async (claim, result, snapshot) => {
      const { error } = await db.rpc("activity_weather_finish", {
        p_ticket: claim.ticket, p_id: claim.id, p_fingerprint: claim.fingerprint,
        p_key: claim.key, p_result: result, p_snapshot: snapshot,
      });
      if (error) throw Error("Weather queue update failed");
    },
  };
  try {
    const requests = await processActivityWeather(queue, provider, budget);
    return Response.json({ requests });
  } catch {
    return new Response(null, { status: 503 });
  }
});
