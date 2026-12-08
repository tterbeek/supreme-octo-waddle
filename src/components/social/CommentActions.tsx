import { useState } from "react";
import { IconFlag, IconTrash, IconUserOff } from "@tabler/icons-react";
import DialogSheet from "../DialogSheet";
import { FormError } from "../forms/FormLayout";
import { socialConversation, type Conversation, type SocialComment } from "../../services/social.service";
import SocialSafetyDialog, { type SafetyTarget } from "./SocialSafetyDialog";

export default function CommentActions({ activityId, comment, viewerId, onClose, onUpdated, onBlocked }: {
  activityId: string;
  comment: SocialComment;
  viewerId?: string;
  onClose: () => void;
  onUpdated: (value: Conversation) => void;
  onBlocked: () => void;
}) {
  const [target, setTarget] = useState<SafetyTarget>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const other = viewerId && viewerId !== comment.author_id;
  const actionClass = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-sm hover:bg-white/50";

  async function remove() {
    setBusy(true);
    setError("");
    try {
      onUpdated(await socialConversation(activityId, "delete_comment", { id: comment.id }));
      onClose();
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  if (target) return <SocialSafetyDialog activity={activityId} target={target} onClose={onClose} onBlocked={onBlocked} />;
  return (
    <DialogSheet title="Comment actions" onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold">{comment.author}</p>
          <p className="whitespace-pre-wrap break-words text-sm text-movenotes-muted">{comment.body}</p>
        </div>
        <FormError>{error}</FormError>
        {other && <div>
          <button type="button" className={actionClass} onClick={() => setTarget({ kind: "comment", content: comment.id, name: comment.author })}><IconFlag size={18} />Report comment</button>
          <button type="button" className={actionClass} onClick={() => setTarget({ kind: "user", content: comment.id, name: comment.author })}><IconFlag size={18} />Report user</button>
          <button type="button" className={actionClass} onClick={() => setTarget({ kind: "block", content: comment.id, name: comment.author, authorId: comment.author_id })}><IconUserOff size={18} />Block user</button>
        </div>}
        {comment.can_delete && <button type="button" className={actionClass} onClick={() => void remove()}><IconTrash size={18} />Delete comment</button>}
      </div>
    </DialogSheet>
  );
}
