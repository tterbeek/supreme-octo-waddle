import openWeatherLogo from "../assets/openweather-logo.svg";
import { useState } from "react";
import {
  IconCloud, IconCloudFog, IconCloudRain, IconCloudSnow, IconCloudStorm,
  IconMoonStars, IconSunLow, IconMoon, IconSun,
} from "@tabler/icons-react";
import ModalSheet from "./ModalSheet";
import type { ActivityWeather } from "../services/activityWeather.service";
import type { UnitSystem } from "../lib/units";

const labels = {
  clear: "Clear", partly_cloudy: "Partly cloudy", cloudy: "Cloudy", fog: "Fog",
  rain: "Rain", snow: "Snow", thunder: "Thunderstorms",
};

export default function ActivityWeatherIndicator({ weather, unitSystem }: {
  weather: ActivityWeather;
  unitSystem: UnitSystem;
}) {
  const [open, setOpen] = useState(false);
  const imperial = unitSystem === "imperial";
  const locale = document.documentElement.lang || navigator.language;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const temp = (value: number | null) => value === null ? null
    : `${number.format(Math.round(imperial ? value * 9 / 5 + 32 : value))}°${imperial ? "F" : "C"}`;
  const speed = (value: number | null) => value === null ? null
    : `${number.format(Math.round(value * (imperial ? 2.236936 : 3.6)))} ${imperial ? "mph" : "km/h"}`;
  const amount = (value: number | null, minutes: number | null) => value === null ? null
    : `${new Intl.NumberFormat(locale, { maximumFractionDigits: imperial ? 2 : 1 }).format(imperial ? value / 25.4 : value)} ${imperial ? "in" : "mm"}${minutes == null ? "" : ` / ${minutes} min`}`;
  const localClock = (value: string | null, date = false) => value && weather.timeZone
    ? new Intl.DateTimeFormat(locale, {
      timeZone: weather.timeZone, ...(date && { dateStyle: "medium" }), timeStyle: "short",
    }).format(new Date(value)) : null;
  const percent = (value: number | null) => value === null ? null
    : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(value / 100);
  const icons = {
    clear: weather.daylight === false ? IconMoon : IconSun,
    partly_cloudy: weather.daylight === false ? IconMoonStars : IconSunLow,
    cloudy: IconCloud, fog: IconCloudFog, rain: IconCloudRain, snow: IconCloudSnow, thunder: IconCloudStorm,
  };
  if (weather.temperatureC === null && weather.condition === null) return null;
  const Icon = weather.condition ? icons[weather.condition] : IconCloud;
  const description = weather.condition ? labels[weather.condition] : null;
  const measurements = [
    ["Conditions", description], ["Temperature", temp(weather.temperatureC)], ["Feels like", temp(weather.apparentC)],
    ["Wind", speed(weather.windMps)], ["Gusts", speed(weather.gustMps)],
    ["Precipitation", amount(weather.precipitationMm, weather.precipitationMinutes)],
    ["Snowfall", amount(weather.snowfallMm, weather.snowfallMinutes)],
    ["Humidity", percent(weather.humidityPct)], ["Cloud cover", percent(weather.cloudPct)],
    ["Sunrise (approx.)", localClock(weather.sunrise)], ["Sunset (approx.)", localClock(weather.sunset)],
  ];
  return <span data-swipe-ignore className="inline-flex" onClick={event => event.stopPropagation()}>
    <button type="button" className="inline-flex items-center gap-1 rounded-sm"
      aria-label={["Estimated weather", description, temp(weather.temperatureC)].filter(Boolean).join(", ")}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon aria-hidden="true" size={16} stroke={1.6} />{temp(weather.temperatureC)}
    </button>
    {open && <ModalSheet title="Activity weather" onClose={() => setOpen(false)}>
      <p className="mn-help">Estimated outdoor weather at the activity start location and time.</p>
      {localClock(weather.activityStart, true) && <p className="text-sm">{localClock(weather.activityStart, true)} · {weather.timeZone}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {measurements.map(([label, value]) => value === null ? null : <div key={label} className="flex items-start justify-between gap-2">
          <dt className="text-movenotes-muted">{label}</dt><dd className="text-right">{value}</dd>
        </div>)}
      </dl>
      {weather.provider === "openweather"
        ? <div className="mn-help space-y-1">
          <a href="https://openweathermap.org/" target="_blank" rel="noreferrer" className="inline-flex flex-wrap items-center gap-2 underline">
            <img src={openWeatherLogo} className="h-5 w-auto rounded bg-white px-1" alt="" />
            Weather data provided by OpenWeather
          </a>
          <p>Sun times are calculated estimates.</p>
        </div>
        : <p className="mn-help">Simulated weather from the MoveNotes test provider.</p>}
    </ModalSheet>}
  </span>;
}
