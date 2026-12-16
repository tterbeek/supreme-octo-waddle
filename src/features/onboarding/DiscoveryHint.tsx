import { useEffect, useState, useSyncExternalStore } from "react";
import { IconAdjustments, IconArrowRight, IconCompass, IconNotebook, IconPhotoPlus, IconShoe, IconSparkles, IconX } from "@tabler/icons-react";
import { overlayStack } from "../../lib/formLifecycle";
import { supabase } from "../../supabaseClient";

const hints = {
  first_activity_memory: [IconPhotoPlus, "Beyond the numbers.", "Your activity is already saved. Add a few words or a photo if there's something you'd like to remember.", "Add a memory"],
  equipment_discovery: [IconShoe, "Something you move with?", "Keep track of your favourite shoes, bike or other equipment.", "Add equipment"],
  activity_preferences: [IconAdjustments, "Make it your own.", "Choose which activities and measurements matter to you.", "Personalise MoveNotes"],
  tiny_tweak_discovery: [IconSparkles, "Try a little something different.", "A Tiny Tweak is a small experiment for your next movement experiences.", "Discover Tiny Tweaks"],
  direction_discovery: [IconCompass, "A direction, not a deadline.", "If it helps, choose something you'd like to move towards.", "Explore Directions"],
  memories_discovery: [IconNotebook, "Little moments worth revisiting.", "Look back at your movement memories.", "Open Memories"],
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
  const [Icon, title, body, label] = hints[id];
  return (
    <aside aria-label={title} className="relative rounded-xl border border-movenotes-primary/20 bg-movenotes-primary/10 px-4 py-3 text-center text-sm dark:bg-amber-900 dark:text-primary-text">
      <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
        <Icon aria-hidden="true" size={34} stroke={1.5} className="text-[#405C4D] dark:text-[#B9CDBE]" />
        <p className="text-balance font-playfair text-lg font-medium italic leading-snug">{title}</p>
        <p className="text-pretty leading-relaxed">{body}</p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded px-2 font-semibold text-[#405C4D] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-[#B9CDBE]"
          onClick={() => { dismiss(); onExplore(); }}
        >
          {label}
          <IconArrowRight aria-hidden="true" size={15} stroke={1.5} className="shrink-0" />
        </button>
      </div>
      <button
        type="button"
        aria-label={`Dismiss tip: ${title}`}
        className="mn-close absolute right-0.5 top-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]"
        onClick={dismiss}
      >
        <IconX aria-hidden="true" size={16} stroke={1.5} className="opacity-70" />
      </button>
    </aside>
  );
}
