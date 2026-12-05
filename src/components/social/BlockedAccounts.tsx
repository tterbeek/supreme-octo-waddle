import { useEffect, useState } from "react";
import ModalSheet from "../ModalSheet";
import { FormError } from "../forms/FormLayout";
import { socialBlockedAccounts, socialUnblock, type BlockedAccount } from "../../services/social.service";

export default function BlockedAccounts({ onClose }: { onClose: () => void }) {
  const [accounts, setAccounts] = useState<BlockedAccount[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    void socialBlockedAccounts().then(items => { if (active) setAccounts(items); })
      .catch(() => { if (active) setError("Could not load blocked accounts."); });
    return () => { active = false; };
  }, [retry]);

  async function unblock(account: BlockedAccount) {
    setBusy(true);
    setError("");
    try {
      await socialUnblock(account.id);
      setAccounts(previous => previous?.filter(item => item.id !== account.id));
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <ModalSheet title="Blocked accounts" onClose={onClose} busy={busy}>
      <FormError>{error}</FormError>
      {!accounts && (error ? <button type="button" className="mn-form-cancel" onClick={() => setRetry(value => value + 1)}>Retry</button>
        : <p role="status">Loading blocked accounts…</p>)}
      {accounts?.length === 0 && <p>You haven’t blocked anyone.</p>}
      {!!accounts?.length && <ul className="divide-y divide-warm-200">
        {accounts.map(account => <li key={account.id} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0 break-words">{account.name}</span>
          <button type="button" className="mn-form-cancel" disabled={busy} aria-label={`Unblock ${account.name}`}
            onClick={() => void unblock(account)}>Unblock</button>
        </li>)}
      </ul>}
    </ModalSheet>
  );
}
