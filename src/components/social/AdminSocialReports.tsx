import { useState } from "react";
import DialogSheet from "../DialogSheet";
import { FormActions, FormError } from "../forms/FormLayout";
import { adminResolveSocialReport, adminSocialReportPhoto, adminSocialReports, type SocialModerationReport } from "../../services/social.service";

type Resolution = "dismiss" | "remove" | "suspend";
const labels = { user: "User", activity: "Shared activity", comment: "Comment", photo: "Photo" };

export default function AdminSocialReports() {
  const [reports, setReports] = useState<SocialModerationReport[]>();
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<{ report: string; url: string }>();
  const [confirmation, setConfirmation] = useState<{ report: SocialModerationReport; action: Resolution }>();

  async function load(append = false) {
    setLoading(true);
    setError("");
    try {
      const cursor = append ? reports?.at(-1) : undefined;
      const result = await adminSocialReports(cursor ? { id: cursor.id, created_at: cursor.created_at } : undefined);
      setReports(previous => append ? [...(previous ?? []), ...result] : result);
      setMore(result.length === 25);
    } catch (failure) { setError((failure as Error).message); }
    finally { setLoading(false); }
  }

  async function preview(report: string) {
    setLoading(true);
    setError("");
    try { setPhoto({ report, url: await adminSocialReportPhoto(report) }); }
    catch (failure) { setError((failure as Error).message); }
    finally { setLoading(false); }
  }

  async function resolve() {
    if (!confirmation) return;
    const { report, action } = confirmation;
    setLoading(true);
    setError("");
    try {
      await adminResolveSocialReport(report.id, action);
      setReports(previous => previous?.filter(item => item.id !== report.id));
      setPhoto(undefined);
      setConfirmation(undefined);
    } catch (failure) { setError((failure as Error).message); }
    finally { setLoading(false); }
  }

  return (
    <section className="space-y-3 rounded-xl border border-warm-200 p-4" aria-labelledby="admin-social-reports">
      <div className="flex items-center justify-between gap-3">
        <h2 id="admin-social-reports" className="font-semibold">Social reports</h2>
        <button type="button" className="mn-form-cancel" disabled={loading} onClick={() => void load()}>{reports ? "Refresh" : "Load reports"}</button>
      </div>
      {!confirmation && <FormError>{error}</FormError>}
      {loading && <p role="status" className="text-sm">Working…</p>}
      {reports?.length === 0 && <p>No open reports.</p>}
      {reports?.map(report => (
        <article className="space-y-2 rounded-xl border border-warm-200 p-3" key={report.id}>
          <h3 className="font-semibold">{labels[report.kind]} · {report.subject}</h3>
          <time className="text-sm text-movenotes-muted" dateTime={report.created_at}>{new Date(report.created_at).toLocaleString()}</time>
          <p className="whitespace-pre-wrap break-words"><span className="font-medium">Report</span> {report.reason}</p>
          {report.evidence && <blockquote className="whitespace-pre-wrap break-words border-l-2 border-warm-200 pl-3 text-sm">{report.evidence}</blockquote>}
          {report.has_photo && (photo?.report === report.id
            ? <img src={photo.url} alt="Reported photo" className="max-h-64 max-w-full rounded-lg"
                onError={() => { setPhoto(undefined); setError("The reported photo is unavailable."); }} />
            : <button type="button" className="mn-form-cancel" disabled={loading} onClick={() => void preview(report.id)}>View reported photo</button>)}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="mn-form-cancel" disabled={loading} onClick={() => { setError(""); setConfirmation({ report, action: "dismiss" }); }}>Dismiss report</button>
            <button type="button" className="mn-form-cancel" disabled={loading}
              onClick={() => { setError(""); setConfirmation({ report, action: report.kind === "user" ? "suspend" : "remove" }); }}>
              {report.kind === "user" ? "Suspend social access" : "Remove shared content"}
            </button>
          </div>
        </article>
      ))}
      {more && <button type="button" className="mn-form-cancel" disabled={loading} onClick={() => void load(true)}>Older reports</button>}
      {confirmation && (
        <DialogSheet title={confirmation.action === "dismiss" ? "Dismiss report?" : confirmation.action === "suspend" ? "Suspend social access?" : "Remove shared content?"}
          presentation="dialog" busy={loading} onClose={() => setConfirmation(undefined)}>
          <p>{confirmation.action === "dismiss" ? "This closes the report."
            : confirmation.action === "suspend" ? "The account loses access to shared activities from other users. Its shares are removed, and it can still use its private Journal."
            : "This removes the reported content from Circle & Communities. Any original activity or photo stays in its owner’s Journal."}</p>
          <FormError>{error}</FormError>
          <FormActions><button type="button" disabled={loading} onClick={() => void resolve()}>Confirm</button></FormActions>
        </DialogSheet>
      )}
    </section>
  );
}
