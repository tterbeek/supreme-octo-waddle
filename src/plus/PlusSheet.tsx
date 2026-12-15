import { PlusWordmark } from "./PlusBrand";
import { Upgrade } from "./Upgrade";
import "./plus.css";
import { useEffect, useRef, useState } from "react";
import ModalSheet from "../components/ModalSheet";
import { supabase } from "../supabaseClient";
import { usePlus } from "./context";
import { verify, type Status } from "./service";
import { allowance, type Billing, type Plan } from "./billing";

type HistoryItem = {
  week: string;
  thought: string | null;
  reflection: string | null;
};
function Membership({ status, close }: { status: Status; close: () => void }) {
  const { refresh } = usePlus();
  const [store, setStore] = useState<Billing>();
  const [message, say] = useState("Checking availability…");
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>();
  const [attempt, retry] = useState(0);
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    setStore(undefined);
    say("Checking availability…");
    void import("./store")
      .then((m) => m.connect(status.user, status.sandbox, status.active))
      .then((result) => {
        if (current) {
          setStore(result);
          say(
            !status.active && !result.plans.length
              ? "No plans available right now."
              : "",
          );
        }
      })
      .catch(() => {
        if (current) say("Billing is unavailable right now.");
      });
    return () => {
      current = false;
    };
  }, [status.user, status.active, status.sandbox, attempt]);
  async function act(action: Plan | "restore" | "manage" | "check") {
    if (busy) return;
    setBusy(true);
    say("Checking your membership…");
    try {
      if (
        (await supabase.auth.getSession()).data.session?.user.id !== status.user
      )
        throw Error();
      if (action === "manage") {
        const url = await store?.manage();
        if (url && new URL(url).protocol === "https:") {
          window.open(url, "_blank", "noopener,noreferrer");
          say("");
        } else
          say(
            "Manage cancellation in the store where you subscribed or use your receipt.",
          );
        return;
      }
      if (action === "restore") await store?.restore();
      if (typeof action !== "string") {
        const before = await verify(status.user, true);
        if (!before.enabled || before.sandbox !== status.sandbox) throw Error();
        if (before.active) {
          refresh();
          say("Plus is active.");
          return;
        }
        if (
          !target.current ||
          (await supabase.auth.getSession()).data.session?.user.id !==
            status.user
        )
          throw Error();
        say("Opening secure checkout…");
        setCheckout(true);
        await action.purchase(target.current);
        setCheckout(false);
        say("Checking your membership…");
      }
      const result = await verify(status.user, true);
      refresh();
      say(
        result.active
          ? "Plus is active."
          : "No active subscription confirmed. If payment is pending, check again shortly.",
      );
    } catch (e) {
      const failure = e as { code?: number | string; errorCode?: number };
      const code = failure.errorCode ?? failure.code;
      say(
        String(code) === "1"
          ? "Purchase cancelled."
          : String(code) === "20"
            ? "Payment pending. Check again shortly."
            : "Could not confirm your membership. Check again before retrying a purchase.",
      );
    } finally {
      setCheckout(false);
      setBusy(false);
    }
  }
  async function viewHistory() {
    const { data, error } = await supabase.rpc("plus_history");
    if (error || !Array.isArray(data))
      say("Could not load your history. Please retry.");
    else setHistory(data as HistoryItem[]);
  }
  const [archive, setArchive] = useState(false);
  const managing = status.active || archive;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (archive) heading.current?.focus();
  }, [archive]);
  return (
    <ModalSheet
      title="MoveNotes Plus"
      titleContent={<PlusWordmark />}
      sheetClassName={managing || checkout ? "plus-panel max-w-xl" : "plus-panel max-w-3xl"}
      onClose={close}
    >
      <div className="text-sm break-words">
        <div ref={target} />
        <div hidden={checkout}>
          {managing ? (
            <section className="text-center space-y-3">
              <h3 tabIndex={-1} ref={heading} className="plus-headline">
                Membership &amp; archive
              </h3>
              {status.active ? (
                <>
                  <p>
                    Plus is active ·{" "}
                    {status.store === "play_store" ? "Google Play" : "Web"}
                  </p>
                  {status.until && (
                    <p>
                      {status.renewing ? "Renews" : "Access until"}{" "}
                      {new Date(status.until).toLocaleDateString()}
                    </p>
                  )}
                  <button
                    type="button"
                    className="plus-buy"
                    disabled={busy}
                    onClick={() => void act("manage")}
                  >
                    Manage or cancel subscription
                  </button>
                </>
              ) : (
                <p>
                  MoveNotes Free
                  {status.until &&
                    Date.parse(status.until) <= Date.now() &&
                    " · Plus ended " +
                      new Date(status.until).toLocaleDateString()}
                </p>
              )}
              <div className="plus-links">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act("check")}
                >
                  Check membership
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void viewHistory()}
                >
                  View saved Companion thoughts and reflections
                </button>
              </div>
              {history &&
                (history.length ? (
                  <>
                    <a
                      download="companion.json"
                      className="inline-flex items-center min-h-11 underline"
                      href={
                        "data:application/json;charset=utf-8," +
                        encodeURIComponent(JSON.stringify(history))
                      }
                    >
                      Download history
                    </a>
                    {history.map((item) => (
                      <article
                        key={item.week}
                        className="border-t plus-divider pt-3 space-y-2 text-left whitespace-pre-line"
                      >
                        <strong>{item.week}</strong>
                        <p>{item.thought}</p>
                        <p>{item.reflection}</p>
                      </article>
                    ))}
                  </>
                ) : (
                  <p>No saved thoughts yet.</p>
                ))}
            </section>
          ) : (
            <Upgrade
              plans={store?.plans ?? []}
              busy={busy}
              purchase={(plan) => void act(plan)}
              close={close}
            />
          )}
        </div>
        <p role="status" className="text-center empty:hidden py-2">
          {message}
        </p>
        <div hidden={checkout} className="border-t plus-divider pt-1 mt-2">
          <div className="plus-links">
            {!store && message.includes("unavailable") && (
              <button type="button" onClick={() => retry((i) => i + 1)}>
                Retry
              </button>
            )}
            {store && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void act("restore")}
              >
                Restore purchases
              </button>
            )}
            {!status.active && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setArchive(!archive)}
              >
                {archive ? "Back to plans" : "Membership & archive"}
              </button>
            )}
            <a target="_blank" rel="noopener" href="/privacy">
              Privacy
            </a>
            <a target="_blank" rel="noopener" href="/terms">
              Terms
            </a>
          </div>
          <p className="plus-fine">
            Free includes your Journal, Memories, sharing, challenges and 50
            stored photos. Up to five photos per activity on either plan. Your
            existing photos stay available after Plus ends.
          </p>
        </div>
      </div>
    </ModalSheet>
  );
}
export function PlusSheet({ close }: { close: () => void }) {
  const { status } = usePlus();
  return status?.enabled ? (
    <Membership key={status.user} status={status} close={close} />
  ) : null;
}
export function PhotoAllowance({
  selected = 0,
  replacing = 0,
  clear,
  gallery = false,
}: {
  selected?: number;
  replacing?: number;
  clear?: () => void;
  gallery?: boolean;
}) {
  const { status, refresh } = usePlus();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  if (!status?.enabled || status.active) return null;
  const info = allowance(status.count, status.active, selected, replacing);
  if (!open && (gallery ? status.dismissed || !info.card : !info.warn))
    return null;
  return (
    <aside
      className={gallery ? "mb-3 rounded-xl border p-4 text-sm" : "text-sm"}
    >
      {gallery ? (
        <>
          <strong>More room for memories</strong>
          <p>
            {status.count} of 50 free photo slots used. Plus offers more space
            and higher quality.
          </p>
        </>
      ) : (
        <p role="status">
          {info.remaining
            ? info.remaining +
              (info.remaining === 1
                ? " photo slot left."
                : " photo slots left.")
            : "Your photo allowance is full. Existing photos are safe."}{" "}
          {info.exceeds &&
            "Choose fewer photos or continue without new photos."}
        </p>
      )}
      <div className="flex flex-wrap gap-4">
        {(gallery || info.exceeds || (!info.remaining && selected > 0)) && (
          <button
            type="button"
            className="underline"
            onClick={() => setOpen(true)}
          >
            Discover Plus
          </button>
        )}
        {info.exceeds && clear && (
          <button type="button" className="underline" onClick={clear}>
            Continue without photos
          </button>
        )}
        {gallery && (
          <button
            type="button"
            className="underline"
            onClick={async () => {
              const { error } = await supabase.rpc("plus_dismiss");
              if (error) setError(true);
              else refresh();
            }}
          >
            Dismiss
          </button>
        )}
      </div>
      {error && <p role="alert">Could not dismiss. Please retry.</p>}
      {open && <PlusSheet close={() => setOpen(false)} />}
    </aside>
  );
}
