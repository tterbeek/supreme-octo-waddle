import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import type { Database } from "../database.types";

type App = Database["public"]["Functions"]["external_activity_connections"]["Returns"][number];

export default function ExternalActivityConnections() {
  const [apps, setApps] = useState<App[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<{ app: string; token: string }>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let current = true;
    void supabase.rpc("external_activity_connections").then(({ data, error }) => {
      if (!current) return;
      if (error) {
        setError("Could not load external app connections.");
        return;
      }
      setApps(data ?? []);
    });
    return () => { current = false; };
  }, []);

  async function change(app: App, action: "issue" | "revoke") {
    setBusy(true);
    setError("");
    setCopied(false);
    setShown(undefined);
    try {
      const { data, error } = await supabase.rpc("manage_external_activity_connection", { p_app: app.app_id, p_action: action });
      if (error || !data || typeof data !== "object" || Array.isArray(data)) throw Error();
      const expiresAt = typeof data.expiresAt === "string" ? data.expiresAt : null;
      if (action === "issue" && typeof data.token === "string") setShown({ app: app.app_id, token: data.token });
      setApps(previous => previous.map(item => item.app_id === app.app_id ? { ...item, expires_at: expiresAt } : item));
    } catch {
      setError("Could not update the connection. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {error && <p role="alert" className="mb-4 mn-error">{error}</p>}
    {apps.map(app => {
      const connected = app.expires_at != null && Date.parse(app.expires_at) > Date.now();
      return <section key={app.app_id} className="w-full bg-warm-100 border border-warm-200 px-4 py-3 rounded-xl mb-4">
        <h2 className="font-semibold text-movenotes-text">{app.app_name}</h2>
        <p className="mt-1 text-sm text-gray-600">Give this app permission to send workouts to your private Journal. The import key expires after 30 days.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="px-3 py-2 rounded-full bg-movenotes-primary text-primary-text text-sm disabled:opacity-60"
            disabled={busy} onClick={() => void change(app, "issue")}>
            {connected ? "Replace import key" : "Create import key"}
          </button>
          {connected && <button type="button" className="px-3 py-2 rounded-full border border-warm-300 text-sm disabled:opacity-60"
            disabled={busy} onClick={() => void change(app, "revoke")}>Revoke access</button>}
        </div>
        {connected && <p className="mt-2 text-xs text-gray-600">Key active until {new Date(app.expires_at!).toLocaleDateString()}</p>}
        {shown?.app === app.app_id && <div className="mt-3 space-y-2">
          <p className="text-sm">Copy this key into the cycling app. It is shown once.</p>
          <input aria-label="External activity import key" className="w-full" readOnly value={shown.token} autoComplete="off" />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="mn-form-cancel" onClick={() => {
              void navigator.clipboard.writeText(shown.token).then(() => setCopied(true)).catch(() => setError("Could not copy the key. Select and copy the text instead."));
            }}>{copied ? "Copied" : "Copy key"}</button>
            <button type="button" className="mn-form-cancel" onClick={() => setShown(undefined)}>Hide key</button>
          </div>
        </div>}
      </section>;
    })}
  </>;
}
