import { describe, expect, it, vi } from "vitest";
import { fakeWeatherProvider, normalizeOpenWeather, openWeatherProvider, solarTimes } from "./activityWeather";
import { processActivityWeather, type WeatherQueue } from "./activityWeatherWorker";

const hour = Date.parse("2024-12-17T05:00:00Z") / 1000;
const input = { lat: 50.85, lon: 4.35, hour };
const claim = { ...input, id: "activity", fingerprint: "input", key: "cache", ticket: "lease" };

describe("Activity weather provider", () => {
  it("requests only the rounded historical hour and coordinates", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      timezone: "Europe/Brussels", data: [{ dt: hour, temp: 6, rain: { "1h": 0 }, weather: [{ id: 802, icon: "02n" }] }],
    }));
    const result = await openWeatherProvider("fixture-key", fetcher)(input);
    const url = fetcher.mock.calls[0][0] as URL;
    expect(url.pathname).toBe("/data/4.0/onecall/timeline/1h");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: "50.85", lon: "4.35", start: String(hour), cnt: "1", units: "metric", appid: "fixture-key",
    });
    expect(result).toMatchObject({
      observedAt: "2024-12-17T05:00:00.000Z", temperatureC: 6, apparentC: null,
      precipitationMm: 0, precipitationMinutes: 60, snowfallMm: null, snowfallMinutes: null, daylight: false,
    });
  });

  it("ignores an unrelated observation and keeps unknown fields null", () => {
    expect(normalizeOpenWeather({ data: [{ dt: hour + 3600, temp: 14 }] }, input, "test")).toBeNull();
    expect(normalizeOpenWeather({ data: [{ dt: hour, temp: null }] }, input, "test"))
      .toMatchObject({ temperatureC: null, humidityPct: null, condition: null });
  });

  it("resolves sunrise on the local calendar day across DST and the date line", () => {
    expect(solarTimes(input, "Europe/Brussels").sunrise).toMatch(/^2024-12-17T07:/);
    const june = Date.parse("2024-06-17T05:00:00Z") / 1000;
    expect(solarTimes({ ...input, hour: june }, "Europe/Brussels").sunrise).toMatch(/^2024-06-17T03:/);
    const nz = solarTimes({ lat: -36.85, lon: 174.76, hour }, "Pacific/Auckland");
    expect(nz.sunrise?.slice(0, 10)).toBe("2024-12-16");
    expect(nz.sunset?.slice(0, 10)).toBe("2024-12-17");
  });

  it("keeps fake estimates deterministic and tied to the requested hour", async () => {
    expect(await fakeWeatherProvider(input)).toEqual(await fakeWeatherProvider(input));
    expect(await fakeWeatherProvider(input)).toMatchObject({ observedAt: "2024-12-17T05:00:00.000Z", provider: "fixture" });
  });
});

describe("Activity weather worker", () => {
  it("records provider timeout as retry and continues the bounded batch", async () => {
    const queue: WeatherQueue = {
      fill: vi.fn(), claim: vi.fn<WeatherQueue["claim"]>().mockResolvedValueOnce(claim).mockResolvedValue(null),
      finish: vi.fn(),
    };
    const fetcher: typeof fetch = async (_url, init) => {
      await new Promise((_, reject) => {
        const keepAlive = setTimeout(() => reject(new Error("Timeout signal not delivered")), 200);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          reject(init.signal?.reason);
        });
      });
      throw new Error("Unreachable");
    };
    expect(await processActivityWeather(queue, openWeatherProvider("test", fetcher, 2), 5)).toBe(1);
    expect(queue.finish).toHaveBeenCalledWith(claim, "retry", null);
  });

  it("caps per-run work and skips external calls for cache hits or a zero budget", async () => {
    const queue: WeatherQueue = {
      fill: vi.fn(), claim: vi.fn().mockResolvedValue({ cached: true }), finish: vi.fn(),
    };
    const provider = vi.fn(fakeWeatherProvider);
    expect(await processActivityWeather(queue, provider, 0)).toBe(0);
    expect(queue.fill).not.toHaveBeenCalled();
    expect(await processActivityWeather(queue, provider, 2)).toBe(0);
    expect(queue.claim).toHaveBeenCalledTimes(8);
    expect(provider).not.toHaveBeenCalled();
  });
});
