import { useEffect, useState } from "react";
import ModalSheet from "./ModalSheet";
import { FormActions, FormCancel } from "./forms/FormLayout";
import { activityWeatherSettings, type WeatherAction, type WeatherSettings } from "../services/activityWeather.service";

export default function ActivityWeatherSettings() {
  const [settings, setSettings] = useState<WeatherSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState<"disable" | "history" | null>(null);
  useEffect(() => {
    let current = true;
    function refresh() {
      void activityWeatherSettings().then(value => { if (current) setSettings(value); }).catch(() => {});
    }
    refresh();
    const timer = window.setInterval(refresh, 20_000);
    return () => { current = false; window.clearInterval(timer); };
  }, []);
  if (!settings) return null;
  async function change(action: WeatherAction) {
    setBusy(true);
    setError(false);
    try {
      setSettings(await activityWeatherSettings(action));
      setConfirm(action === "count" ? "history" : null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return <section className="space-y-3 rounded-xl border border-movenotes-border p-4" aria-labelledby="activity-weather-heading">
    <h2 id="activity-weather-heading" className="font-semibold">Activity weather</h2>
    <p className="mn-help">If you opt in, MoveNotes sends the approximate start location and hour of eligible activities to OpenWeather to estimate outdoor conditions. Weather stays private in MoveNotes.</p>
    <label className="flex items-center justify-between gap-3">
      Add weather automatically
      <input type="checkbox" checked={settings.enabled} disabled={busy}
        onChange={event => event.target.checked ? void change("enable") : setConfirm("disable")} />
    </label>
    <label className="flex items-center justify-between gap-3">
      Show weather in Journal
      <input type="checkbox" checked={settings.visible} disabled={busy}
        onChange={event => void change(event.target.checked ? "show" : "hide")} />
    </label>
    {settings.enabled && <div className="space-y-2">
      {settings.backfill === "running" && <p role="status" className="mn-help">Adding weather in the background, within the daily request limit.</p>}
      {settings.backfill === "paused" && <p role="status" className="mn-help">Historical weather is paused.</p>}
      {settings.backfill === "complete" && <p role="status" className="mn-help">Historical weather request complete.</p>}
      {settings.backfill === "running"
        ? <button type="button" className="mn-form-cancel min-h-11" disabled={busy} onClick={() => void change("pause")}>Pause historical weather</button>
        : <button type="button" className="mn-form-cancel min-h-11" disabled={busy} onClick={() => void change("count")}>
          {settings.backfill === "paused" ? "Resume historical weather" : "Add weather to past activities"}
        </button>}
    </div>}
    {error && !confirm && <p role="alert" className="mn-error">Couldn’t update weather settings. Try again.</p>}
    {confirm && <ModalSheet title={confirm === "history" ? "Add weather to past activities" : "Turn off activity weather"}
      busy={busy} onClose={() => setConfirm(null)}>
      {confirm === "history"
        ? <p className="mn-help">{settings.eligible === 1 ? "1 eligible activity" : `${settings.eligible.toLocaleString()} eligible activities`}. MoveNotes will look up weather in the background. You can pause and resume from Settings.</p>
        : <p className="mn-help">Turning weather off removes saved weather and cancels pending requests for this account.</p>}
      {error && <p role="alert" className="mn-error">Couldn’t update weather settings. Try again.</p>}
      <FormCancel>Cancel</FormCancel>
      {confirm === "disable" || settings.eligible > 0 ? <FormActions><button type="button" disabled={busy}
        onClick={() => void change(confirm === "disable" ? "disable" : "start")}>
        {confirm === "disable" ? "Turn off and remove weather" : "Continue"}
      </button></FormActions> : null}
    </ModalSheet>}
  </section>;
}
