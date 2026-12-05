import { useEffect, useState } from "react";
import DialogSheet from "../DialogSheet";
import { FormActions, FormError } from "../forms/FormLayout";
import { SOCIAL_TERMS_REQUIRED_EVENT } from "../../config/social";
import { socialTerms } from "../../services/social.service";

const socialTermsVersion = "2026-12-05";

export function SocialTermsRules() {
  return (
    <div className="space-y-3">
      <p>These rules apply to activities, comments, photos and other content shared in Circle &amp; Communities.</p>
      <p>Do not share or engage in:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Harassment, bullying, hate speech, threats, or encouragement of violence.</li>
        <li>Sexually explicit material, sexual exploitation, or any child sexual abuse or exploitation.</li>
        <li>Graphic violence, illegal activity, scams, spam, or impersonation.</li>
        <li>Sharing someone’s private information, location, or images without permission.</li>
      </ul>
      <p>You can report content or accounts to MoveNotes and block unwanted interactions. MoveNotes may remove shared content or suspend an account’s social access for violations.</p>
    </div>
  );
}

export function openSocialTerms() {
  window.dispatchEvent(new Event(SOCIAL_TERMS_REQUIRED_EVENT));
}

export default function SocialTermsPrompt() {
  const [open, setOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(SOCIAL_TERMS_REQUIRED_EVENT, show);
    return () => window.removeEventListener(SOCIAL_TERMS_REQUIRED_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setReady(false);
    void socialTerms().then(status => {
      if (!active) return;
      if (status.version !== socialTermsVersion) {
        setError("Update MoveNotes to read and accept the current Social Terms.");
        return;
      }
      setAccepted(status.accepted);
      setReady(true);
    }).catch(() => { if (active) setError("Could not check the Social Terms. Close and try again."); });
    return () => { active = false; };
  }, [open]);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      await socialTerms(socialTermsVersion);
      setOpen(false);
    } catch (failure) {
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }

  return open && (
    <DialogSheet title="Social Terms" presentation="dialog" layerDepth={12000} busy={busy} onClose={() => setOpen(false)}>
      <div className="space-y-4 text-sm">
        <SocialTermsRules />
        <p>Read the <a href="/terms#social-terms" target="_blank" rel="noopener noreferrer" className="underline">Terms of Service</a>.</p>
        <FormError>{error}</FormError>
        {ready && (accepted
          ? <p>You’ve accepted these Social Terms.</p>
          : <p>Accept before sharing or commenting. Automatic sharing starts again for new activities.</p>)}
      </div>
      <FormActions><button type="button" disabled={!ready || busy} onClick={() => accepted ? setOpen(false) : void accept()}>
        {accepted ? "Done" : "Accept Social Terms"}
      </button></FormActions>
    </DialogSheet>
  );
}
