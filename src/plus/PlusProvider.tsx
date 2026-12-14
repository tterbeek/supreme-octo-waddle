import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlusContext } from "./context";
import { changed, readStatus, verify, type Status } from "./service";
import { COMPANION_PREFERENCES_CHANGED } from "../services/companion.service";

function refresh() {
  window.dispatchEvent(new Event(changed));
}
export default function PlusProvider({
  user,
  children,
}: {
  user?: string;
  children: ReactNode;
}) {
  const previous = useRef<boolean | undefined>(undefined);
  const [current, set] = useState<Status | null>(null);
  const status = user && current?.user === user ? current : null;
  useEffect(() => {
    let epoch = 0;
    previous.current = undefined;
    if (!user) {
      set(null);
      return;
    }
    async function load() {
      if (!user) return;
      const id = ++epoch;
      try {
        const snapshot = await readStatus(user);
        if (id !== epoch) return;
        set(snapshot);
        if (
          snapshot.enabled &&
          (!snapshot.checked ||
            Date.now() - Date.parse(snapshot.checked) > 300000)
        ) {
          const fresh = await verify(user);
          if (id === epoch) set(fresh);
        }
      } catch {
        /* Preserve the last verified snapshot. Uploads recheck independently. */
      }
    }
    const visible = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener(changed, load);
    document.addEventListener("visibilitychange", visible);
    void load();
    return () => {
      epoch++;
      window.removeEventListener(changed, load);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [user]);
  useEffect(() => {
    if (!status?.enabled) return;
    if (previous.current !== undefined && previous.current !== status.active)
      window.dispatchEvent(new Event(COMPANION_PREFERENCES_CHANGED));
    previous.current = status.active;
    if (!status.active || !status.until) return;
    // Long annual periods exceed the browser timer maximum.
    const expiry = Date.parse(status.until);
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const remaining = expiry - Date.now();
      timer = setTimeout(
        remaining > 86400000 ? schedule : refresh,
        Math.min(86400000, Math.max(1000, remaining + 500)),
      );
    }
    schedule();
    return () => clearTimeout(timer);
  }, [status?.enabled, status?.active, status?.until, user]);
  return (
    <PlusContext.Provider value={{ status, refresh }}>
      {children}
    </PlusContext.Provider>
  );
}
