import { useId, useState } from "react";
import DialogSheet from "../DialogSheet";
import { FormActions, FormError } from "../forms/FormLayout";
import FormTextarea from "../forms/FormTextarea";
import { socialSafetyAction, type SocialSafetyKind } from "../../services/social.service";

export type SafetyTarget = { kind: SocialSafetyKind; content?: string; name: string; authorId?: string };
const titles: Record<SocialSafetyKind, string> = {
  user: "Report user",
  activity: "Report activity",
  comment: "Report comment",
  photo: "Report photo",
  block: "Block user?",
};

export default function SocialSafetyDialog({ activity, target, onClose, onBlocked }: {
  activity: string; target: SafetyTarget; onClose: () => void; onBlocked?: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const blocking = target.kind === "block";

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await socialSafetyAction(activity, target.kind, target.content, blocking ? undefined : reason.trim(), blocking ? target.authorId : undefined);
      if (blocking) {
        onClose();
        onBlocked?.();
      } else {
        setReason("");
        setSent(true);
      }
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <DialogSheet title={sent ? "Report sent" : titles[target.kind]} presentation="dialog" onClose={onClose} busy={busy} dirty={!sent && !!reason.trim()}>
      {sent ? <p>MoveNotes will review your report.</p> : blocking ? (
        <p>Block {target.name} across Circle &amp; Communities. You can unblock them in Settings.</p>
      ) : (
        <div className="mn-field">
          <label htmlFor={id}>What should MoveNotes review?</label>
          <FormTextarea id={id} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} />
          <p className="text-sm text-movenotes-muted">Your report goes to MoveNotes moderation.</p>
        </div>
      )}
      <FormError>{error}</FormError>
      <FormActions><button type="button" disabled={busy || (!sent && !blocking && !reason.trim())}
        onClick={() => sent ? onClose() : void submit()}>
        {sent ? "Done" : blocking ? "Block user" : "Send report"}
      </button></FormActions>
    </DialogSheet>
  );
}
