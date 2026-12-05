import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import HeaderLogo from "../components/HeaderLogo";
import PublicTopNav from "../components/PublicTopNav";
import FormPage from "../components/forms/FormPage";
import { FormActions, FormError } from "../components/forms/FormLayout";
import { allowFormNavigation } from "../lib/formLifecycle";
import {
  clearDeletedAccountData, confirmAccountDeletion, deletionPolicy, deletionStatus, readDeletionReceipt,
  saveDeletionReceipt, sendDeletionCode, type DeletionPolicy, type DeletionReceipt, type DeletionResult,
} from "../services/accountDeletion.service";

const supportRequest = "mailto:info@movenotes.app?subject=MoveNotes%20account%20deletion%20request";

export function DeletionRetention({ policy }: { policy?: DeletionPolicy }) {
  return (
    <div className="space-y-2 text-sm text-movenotes-muted">
      <p>Deletion removes your data from the live service.
        {policy?.backupDays === 0 ? " MoveNotes does not retain provider-managed database backups or PITR restore points." : policy?.backupDays
          ? ` The configured backup and restore window is up to ${policy.backupDays} days.` : " The backup window depends on our hosting configuration."}
        {policy?.logDays !== undefined && policy.logDays !== null
          ? ` Operational logs are retained for up to ${policy.logDays} days.` : " Hosting log retention depends on the service plan."}
      </p>
      <p>A minimal deletion receipt is kept for seven days so you can confirm completion. Content sent to a service provider is subject to that provider’s retention rules.</p>
    </div>
  );
}

export default function DeleteAccountPage({ account }: { account?: { id: string; email?: string } }) {
  const [email, setEmail] = useState(account?.email ?? "");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [policy, setPolicy] = useState<DeletionPolicy>();
  const [receipt, setReceipt] = useState<DeletionReceipt | null>(readDeletionReceipt);
  const [status, setStatus] = useState<DeletionResult>();
  const [localCleared, setLocalCleared] = useState<boolean>();
  const [refresh, setRefresh] = useState(0);
  const cleaning = useRef(false);

  useEffect(() => {
    let active = true;
    void deletionPolicy().then(value => { if (active) setPolicy(value); })
      .catch(() => { if (active) setPolicy({ available: false, backupDays: null, logDays: null }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!receipt || status?.state === "complete") return;
    const controller = new AbortController();
    const update = () => {
      void deletionStatus(receipt.token, controller.signal).then(result => {
        if (controller.signal.aborted) return;
        setStatus(result);
        setError("");
      }).catch(failure => {
        if (controller.signal.aborted) return;
        if (failure.status === 404 && !status) {
          saveDeletionReceipt(null);
          setReceipt(null);
          return;
        }
        setError("Could not check the request just now. You can try again here.");
      });
    };
    update();
    const timer = window.setInterval(update, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [receipt, status?.state, refresh]);

  useEffect(() => {
    if (!receipt || !status || localCleared === true || cleaning.current) return;
    cleaning.current = true;
    void clearDeletedAccountData({ ...receipt, userId: status.userId ?? receipt.userId }).then(setLocalCleared).catch(() => setLocalCleared(false)).finally(() => { cleaning.current = false; });
  }, [receipt, status?.state, localCleared]);

  async function send() {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Enter your MoveNotes email address.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await sendDeletionCode(address);
      setEmail(address);
      setCodeSent(true);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!confirmed || !/^\d{6,12}$/.test(code.trim())) return;
    setBusy(true);
    setError("");
    const next = readDeletionReceipt() ?? { token: crypto.randomUUID(), userId: account?.id };
    saveDeletionReceipt(next);
    try {
      const result = await confirmAccountDeletion(next.token, email, code.trim(), account?.id);
      setCode("");
      const verifiedReceipt = { ...next, userId: result.userId ?? next.userId };
      saveDeletionReceipt(verifiedReceipt);
      setReceipt(verifiedReceipt);
      setStatus(result);
    } catch (failure) {
      // Keep the receipt on a server/network failure so a lost response can
      // be resumed on this page even if the successful request banned Auth.
      if ((failure as { status?: number }).status === 401) saveDeletionReceipt(null);
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }

  function goToWelcome() {
    saveDeletionReceipt(null);
    allowFormNavigation(() => window.location.replace("/"));
  }

  const waiting = !!receipt && status?.state !== "complete";
  return (
    <div className="relative min-h-dvh bg-movenotes-bg px-4 pb-10 pt-20 text-movenotes-text">
      <PublicTopNav />
      <div className="flex justify-center"><HeaderLogo /></div>
      <FormPage title="Delete your MoveNotes account" backTo={account ? "/settings" : "/"}
        dirty={!receipt && !!code} busy={busy}>
        {status?.state === "complete" ? (
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Your account has been deleted</h2>
            <p role="status">Your MoveNotes account and associated live data have been removed.</p>
            {status.polarConnected && <p>To remove the connection from Polar as well, disconnect MoveNotes in Polar Flow.</p>}
            {status.stravaUnconfirmed && <p>MoveNotes removed its copy of your Strava credentials. You can confirm revocation in Strava’s connected app settings.</p>}
            {localCleared === false && <p>Some local files could not be cleared. You can remove this app’s data in your device or browser settings.</p>}
            <FormActions><button type="button" disabled={localCleared === undefined} onClick={goToWelcome}>Return to welcome</button></FormActions>
          </div>
        ) : waiting ? (
          <div className="space-y-3">
            <p role="status">{status ? "Your verified deletion is in progress. You can close this page and return to check its status." : "Checking your deletion request…"}</p>
            <FormError>{error}</FormError>
            {error && <button type="button" className="mn-form-cancel" onClick={() => setRefresh(previous => previous + 1)}>Check again</button>}
            <p className="text-sm"><a className="underline" href={supportRequest}>Contact MoveNotes support</a> if you need help with the request.</p>
          </div>
        ) : (
          <>
            <p>This permanently deletes your account, activities and GPS routes, Journal and Companion content, uploaded media, preferences, and your posts and interactions in Circle &amp; Communities.</p>
            <p>Communities with active members can continue under a new owner. Their Journal entries stay theirs. Activity records in Polar or Strava and copies you previously shared outside MoveNotes remain with those services or recipients.</p>
            <DeletionRetention policy={policy} />
            <p className="text-sm">Verify with a one-time email code. You can do this here without signing in to MoveNotes or installing the app.</p>
            {!policy?.available && policy && <p role="status">Online deletion is temporarily unavailable. Use the verified support process below.</p>}
            <div className="mn-field">
              <label htmlFor="deletion-email">MoveNotes email address</label>
              <input id="deletion-email" type="email" autoComplete="email" value={email} readOnly={codeSent || !!account?.email}
                onChange={event => setEmail(event.target.value)} />
            </div>
            {codeSent && <>
              <p className="text-sm" role="status">If this address has a MoveNotes account, a code has been requested.</p>
              <div className="mn-field"><label htmlFor="deletion-code">Email verification code</label>
                <input id="deletion-code" inputMode="numeric" autoComplete="one-time-code" value={code}
                  onChange={event => setCode(event.target.value)} />
              </div>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
                <span>I want to permanently delete my MoveNotes account and its data.</span>
              </label>
              <button type="button" className="mn-form-cancel" onClick={() => { setCodeSent(false); setCode(""); setConfirmed(false); setError(""); }}>Request another code</button>
            </>}
            <FormError>{error}</FormError>
            <FormActions><button type="button" disabled={!policy?.available || busy || (codeSent && (!confirmed || !/^\d{6,12}$/.test(code.trim())))}
              onClick={() => void (codeSent ? remove() : send())}>{codeSent ? "Permanently delete account" : "Send verification code"}</button></FormActions>
            <section className="space-y-2 border-t border-warm-200 pt-4 text-sm">
              <h2 className="font-semibold">Can’t access your email?</h2>
              <p><a className="underline" href={supportRequest}>Request verified deletion through MoveNotes support</a>. Include your account email and how we can reach you. We’ll verify ownership before acting. Keep passwords and verification codes private.</p>
              <Link to="/privacy" className="underline">Privacy Policy</Link>
            </section>
          </>
        )}
      </FormPage>
    </div>
  );
}
