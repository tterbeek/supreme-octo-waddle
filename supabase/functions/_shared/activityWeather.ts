export type WeatherInput = { lat: number; lon: number; hour: number };
export type WeatherCondition = "clear" | "partly_cloudy" | "cloudy" | "fog" | "rain" | "snow" | "thunder";
export type WeatherSnapshot = {
  version: 1;
  provider: "openweather" | "fixture";
  observedAt: string;
  retrievedAt: string;
  timeZone: string | null;
  condition: WeatherCondition | null;
  temperatureC: number | null;
  apparentC: number | null;
  windMps: number | null;
  gustMps: number | null;
  precipitationMm: number | null;
  precipitationMinutes: number | null;
  snowfallMm: number | null;
  snowfallMinutes: number | null;
  humidityPct: number | null;
  cloudPct: number | null;
  sunrise: string | null;
  sunset: string | null;
  daylight: boolean | null;
  nextLocalDaySun?: { sunrise: string | null; sunset: string | null };
};

export type WeatherProvider = (input: WeatherInput) => Promise<WeatherSnapshot | null>;

const radians = Math.PI / 180;
const dayMs = 86_400_000;
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const iso = (value: number) => new Date(value * 1000).toISOString();
const wrap = (value: number, range: number) => ((value % range) + range) % range;

function locationDate(timestamp: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(timestamp * 1000));
}

// Approximate apparent sunrise/sunset at zenith 90.833°. Choose the UTC
// instant on the requested local civil day, including across the date line.
export function solarTimes(input: WeatherInput, timeZone: string) {
  const civilDate = locationDate(input.hour, timeZone);
  const localMidnight = Date.parse(civilDate + "T00:00:00Z");
  const year = new Date(localMidnight).getUTCFullYear();
  const day = (localMidnight - Date.UTC(year, 0, 1)) / dayMs + 1;
  const longitudeHour = input.lon / 15;
  function crossing(rising: boolean) {
    const estimate = day + ((rising ? 6 : 18) - longitudeHour) / 24;
    const mean = 0.9856 * estimate - 3.289;
    const longitude = wrap(mean + 1.916 * Math.sin(mean * radians) + 0.020 * Math.sin(2 * mean * radians) + 282.634, 360);
    let ascension = wrap(Math.atan(0.91764 * Math.tan(longitude * radians)) / radians, 360);
    ascension += 90 * (Math.floor(longitude / 90) - Math.floor(ascension / 90));
    const sinDeclination = 0.39782 * Math.sin(longitude * radians);
    const cosDeclination = Math.sqrt(1 - sinDeclination ** 2);
    const angle = (Math.cos(90.833 * radians) - sinDeclination * Math.sin(input.lat * radians))
      / (cosDeclination * Math.cos(input.lat * radians));
    if (angle < -1 || angle > 1 || !Number.isFinite(angle)) return null;
    const degrees = Math.acos(angle) / radians;
    const hour = (rising ? 360 - degrees : degrees) / 15;
    const utcHour = wrap(hour + ascension / 15 - 0.06571 * estimate - 6.622 - longitudeHour, 24);
    const base = localMidnight + Math.round(utcHour * 60) * 60_000;
    const utc = [base, base - dayMs, base + dayMs].find(value => locationDate(value / 1000, timeZone) === civilDate);
    return utc === undefined ? null : new Date(utc).toISOString();
  }
  return { sunrise: crossing(true), sunset: crossing(false) };
}

function condition(code: number | null): WeatherCondition | null {
  if (code === null) return null;
  if (code >= 200 && code < 300) return "thunder";
  if (code >= 300 && code < 600) return "rain";
  if (code >= 600 && code < 700) return "snow";
  if (code >= 700 && code < 800) return "fog";
  if (code === 800) return "clear";
  if (code === 801 || code === 802) return "partly_cloudy";
  if (code === 803 || code === 804) return "cloudy";
  return null;
}

type Hour = {
  dt?: unknown; temp?: unknown; feels_like?: unknown; wind_speed?: unknown; wind_gust?: unknown;
  rain?: { "1h"?: unknown }; snow?: { "1h"?: unknown }; humidity?: unknown; clouds?: unknown;
  weather?: { id?: unknown; icon?: string }[];
};

export function normalizeOpenWeather(payload: { timezone?: unknown; data?: Hour[] }, input: WeatherInput,
  retrievedAt: string): WeatherSnapshot | null {
  if (!Array.isArray(payload.data)) return null;
  const row = payload.data.find(item => item && finite(item.dt) === input.hour);
  if (!row) return null;
  let timeZone = typeof payload.timezone === "string" ? payload.timezone : null;
  let times: ReturnType<typeof solarTimes> = { sunrise: null, sunset: null };
  let nextLocalDaySun: WeatherSnapshot["nextLocalDaySun"];
  if (timeZone) {
    try {
      times = solarTimes(input, timeZone);
      const hourEnd = input.hour + 3599;
      if (locationDate(input.hour, timeZone) !== locationDate(hourEnd, timeZone)) {
        nextLocalDaySun = solarTimes({ ...input, hour: hourEnd }, timeZone);
      }
    } catch { timeZone = null; }
  }
  const precipitationMm = finite(row.rain?.["1h"]);
  const snowfallMm = finite(row.snow?.["1h"]);
  const icon = row.weather?.[0]?.icon;
  return {
    version: 1, provider: "openweather", observedAt: iso(input.hour), retrievedAt, timeZone,
    condition: condition(finite(row.weather?.[0]?.id)),
    temperatureC: finite(row.temp), apparentC: finite(row.feels_like),
    windMps: finite(row.wind_speed), gustMps: finite(row.wind_gust),
    precipitationMm, precipitationMinutes: precipitationMm === null ? null : 60,
    snowfallMm, snowfallMinutes: snowfallMm === null ? null : 60,
    humidityPct: finite(row.humidity), cloudPct: finite(row.clouds), ...times,
    ...(nextLocalDaySun && { nextLocalDaySun }),
    daylight: icon?.endsWith("d") ? true : icon?.endsWith("n") ? false : null,
  };
}

export function openWeatherProvider(key: string, fetcher: typeof fetch = fetch, timeoutMs = 5_000): WeatherProvider {
  return async input => {
    const url = new URL("https://api.openweathermap.org/data/4.0/onecall/timeline/1h");
    url.search = new URLSearchParams({
      lat: input.lat.toFixed(2), lon: input.lon.toFixed(2), start: String(input.hour),
      cnt: "1", units: "metric", appid: key,
    }).toString();
    const response = await fetcher(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Weather provider request failed");
    return normalizeOpenWeather(await response.json(), input, new Date().toISOString());
  };
}

export const fakeWeatherProvider: WeatherProvider = async input => {
  const timeZone = "Europe/Brussels";
  const month = new Date(input.hour * 1000).getUTCMonth();
  const winter = month === 11 || month < 2;
  const result = normalizeOpenWeather({ timezone: timeZone, data: [{
    dt: input.hour, temp: winter ? 6 : 19, feels_like: winter ? 4 : 18, wind_speed: 3, wind_gust: 5,
    humidity: 75, clouds: 36, rain: { "1h": 0 }, weather: [{ id: 802 }],
  }] }, input, iso(input.hour + 3600));
  return result && { ...result, provider: "fixture" };
};
