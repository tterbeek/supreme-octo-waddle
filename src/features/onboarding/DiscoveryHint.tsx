import { useEffect, useState, useSyncExternalStore } from "react";
import { IconBulb, IconX } from "@tabler/icons-react";
import { overlayStack } from "../../lib/formLifecycle";
import { supabase } from "../../supabaseClient";

const hints = {
  first_activity_memory: ["Beyond the numbers.", "Your activity is already saved. Add a few words or a photo if there's something you'd like to remember.", "Add a memory"],
  equipment_discovery: ["Something you move with?", "Keep track of your favourite shoes, bike or other equipment.", "Add equipment"],
  activity_preferences: ["Make it your own.", "Choose which activities and measurements matter to you.", "Personalise MoveNotes"],
  tiny_tweak_discovery: ["Try a little something different.", "A Tiny Tweak is a small experiment for your next movement experiences.", "Discover Tiny Tweaks"],
  direction_discovery: ["A direction, not a deadline.", "If it helps, choose something you'd like to move towards.", "Explore Directions"],
  memories_discovery: ["Little moments worth revisiting.", "Look back at your movement memories.", "Open Memories"],
} as const;

export type HintId = keyof typeof hints;
const key = (id: HintId) => `movenotes_hint_${id}`;

export function DiscoveryHint({ id, onExplore, allowInDialog = false }: {
  id: HintId; onExplore: () => void; allowInDialog?: boolean;
}) {
  const activeDialog = useSyncExternalStore(overlayStack.subscribe, overlayStack.top, () => null);
  const [owner, setOwner] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    let authChanged = false;
    const load = (user: { id: string; user_metadata?: Record<string, unknown> } | undefined) => {
      const dismissed = user && (user.user_metadata?.[key(id)] || localStorage.getItem(`${key(id)}:${user.id}`));
      if (current) setOwner(user && !dismissed ? user.id : null);
    };
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authChanged = true;
      load(session?.user);
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (!authChanged) load(data.session?.user);
    });
    return () => { current = false; data.subscription.unsubscribe(); };
  }, [id]);

  function dismiss() {
    if (!owner) return;
    localStorage.setItem(`${key(id)}:${owner}`, "true");
    setOwner(null);
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.id === owner) void supabase.auth.updateUser({ data: { [key(id)]: true } });
    });
  }

  if (!owner || (activeDialog && !allowInDialog)) return null;
  const [title, body, label] = hints[id];
  return <aside aria-label={title} className="flex items-start gap-2 rounded-xl border border-movenotes-primary/20 bg-movenotes-primary/10 px-3 py-2 text-sm dark:bg-amber-900 dark:text-primary-text">
    <IconBulb aria-hidden="true" size={19} className="mt-1 shrink-0 text-movenotes-primary" />
    <div className="min-w-0 flex-1">
      <strong>{title}</strong>
      <p className="mt-1">{body}</p>
      <button type="button" className="min-h-11 text-left font-semibold underline" onClick={() => { dismiss(); onExplore(); }}>{label}</button>
    </div>
    <button type="button" aria-label={`Dismiss tip: ${title}`} className="mn-close" onClick={dismiss}><IconX aria-hidden="true" size={18} /></button>
  </aside>;
}
