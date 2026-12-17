import { useEffect, useState } from "react";
import { activityWeatherSettings, readActivityWeather, type ActivityWeather } from "../services/activityWeather.service";

export function useJournalWeather(userId: string | null, ids: string[], revision: string) {
  const [weather, setWeather] = useState(new Map<string, ActivityWeather>());
  const idKey = ids.join(",");
  useEffect(() => {
    if (!userId || !idKey) return;
    let active = true;
    let updating = false;
    async function refresh() {
      if (updating || document.visibilityState === "hidden") return;
      updating = true;
      try {
        const settings = await activityWeatherSettings();
        const value = settings.visible && settings.enabled ? await readActivityWeather(idKey.split(",")) : new Map();
        if (active) setWeather(value);
      } catch {
        if (active) setWeather(new Map());
      } finally {
        updating = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, idKey, revision]);
  return userId && idKey ? weather : new Map<string, ActivityWeather>();
}
