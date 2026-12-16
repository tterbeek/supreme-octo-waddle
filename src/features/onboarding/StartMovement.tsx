import { useEffect, useState } from "react";
import { IconActivity, IconChevronRight, IconNotebook, IconRun } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { WORDMARK } from "../../lib/brand";
import { canStartRecording, completionKey, platform, type StartMode } from "./onboardingState";
import { fetchPolarConnection } from "../../services/polar.service";
import { fetchUserStravaConnection, STRAVA_INTEGRATION_PAUSED } from "../../services/strava.service";
import { supabase } from "../../supabaseClient";
import ModalSheet from "../../components/ModalSheet";
import woodland from "../../plus/woodland.webp";

type Provider = "strava" | "polar";
const providers: { id: Provider; label: string; copy: string; configured: boolean }[] = [
  { id: "strava", label: "Strava", copy: "Bring activities into your Journal.", configured: !STRAVA_INTEGRATION_PAUSED && !!import.meta.env.VITE_STRAVA_CLIENT_ID },
  { id: "polar", label: "Polar Flow", copy: "Sync your recorded workouts.", configured: !!import.meta.env.VITE_POLAR_CLIENT_ID },
];

function useConnections(userId: string | null, enabled: boolean) {
  const [check, setCheck] = useState<{ owner: string; values: Partial<Record<Provider, boolean>> }>();
  useEffect(() => {
    if (!userId || !enabled) return;
    let cancelled = false;
    Promise.allSettled([
      providers[0].configured ? fetchUserStravaConnection() : Promise.resolve(null),
      providers[1].configured ? fetchPolarConnection() : Promise.resolve(null),
    ]).then(([strava, polar]) => {
      if (!cancelled) setCheck({ owner: userId, values: {
        strava: strava.status === "fulfilled" ? Boolean(strava.value) : undefined,
        polar: polar.status === "fulfilled" ? Boolean(polar.value?.connected) : undefined,
      }});
    });
    return () => { cancelled = true; };
  }, [enabled, userId]);
  return check?.owner === userId ? check.values : {};
}

function Wordmark() {
  return <span aria-label="MoveNotes" className="text-3xl tracking-tight">
    <span className="font-nunito font-bold" style={{ color: WORDMARK.move.color }}>{WORDMARK.move.text}</span>
    <span className="font-playfair italic font-medium" style={{ color: WORDMARK.notes.color }}>{WORDMARK.notes.text}</span>
  </span>;
}

function Action({ label, copy, icon: Icon, onClick }: { label: string; copy: string; icon: typeof IconRun; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-movenotes-border/70 bg-movenotes-primary/5 p-3 text-left hover:bg-movenotes-primary/10">
    <Icon aria-hidden="true" size={22} className="shrink-0 text-movenotes-primary" />
    <span className="min-w-0 flex-1"><strong className="block text-sm">{label}</strong><span className="text-xs opacity-80">{copy}</span></span>
    <IconChevronRight aria-hidden="true" size={16} className="shrink-0" />
  </button>;
}

function ProviderActions({ userId, onNavigate }: { userId: string | null; onNavigate: (provider: Provider) => void }) {
  const connected = useConnections(userId, Boolean(userId));
  const options = providers.filter(p => p.configured && (platform() === "web" || connected[p.id] === true));
  if (!options.length) return null;
  return <div className="space-y-2">
    <p className="text-xs font-semibold tracking-wide opacity-75">Connect your existing activities</p>
    {options.map(p => <Action key={p.id} icon={IconActivity} label={connected[p.id] === true ? `Manage ${p.label}` : connected[p.id] === false ? `Connect ${p.label}` : `${p.label} settings`}
      copy={connected[p.id] === true ? "Connected. Open sync settings." : p.copy} onClick={() => onNavigate(p.id)} />)}
  </div>;
}

export function Welcome({ userId, newAccount, onStart }: { userId: string; newAccount: boolean; onStart: (mode: StartMode) => void }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => {
    const state = localStorage.getItem(completionKey(userId));
    return state === "restart" || (!state && newAccount);
  });
  const [choose, setChoose] = useState(false);
  function finish() {
    localStorage.setItem(completionKey(userId), "done");
    setOpen(false);
    if (newAccount) void supabase.auth.updateUser({ data: { movenotes_welcome_pending: false } });
  }
  if (!open) return null;
  return <ModalSheet title={choose ? "Choose how to begin" : "Welcome to MoveNotes"} titleContent={<Wordmark />} onClose={finish}
    sheetClassName="max-w-lg dark:bg-amber-900 dark:text-primary-text">
    <div className="space-y-4">
      <img src={woodland} alt="" className={`w-full rounded-xl object-cover ${choose ? "aspect-[4/1]" : "aspect-[2.4/1]"}`} />
      <div className="space-y-2 text-center">
        <h3 className="font-playfair text-2xl italic">{choose ? "Make your movement yours." : "Movement is more than numbers."}</h3>
        <p className="text-sm">{choose ? "Bring activities into your Journal in whatever way suits you." : "Remember where you went, how it felt and the little moments along the way."}</p>
      </div>
      {choose ? <>
        <ProviderActions userId={userId} onNavigate={provider => { finish(); navigate(`/settings/connections#${provider}`); }} />
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wide opacity-75">Or use MoveNotes on its own</p>
          {canStartRecording() && <Action icon={IconRun} label="Record an activity" copy="Capture movement with live recording." onClick={() => { finish(); onStart("record"); }} />}
          <Action icon={IconNotebook} label="Log an activity" copy="Simply write down what you did." onClick={() => { finish(); onStart("log"); }} />
        </div>
        <p className="text-center text-xs opacity-75">You can always connect or change things later.</p>
        <div className="flex flex-wrap justify-between"><button className="mn-form-cancel" onClick={() => setChoose(false)}>Back</button><button className="mn-form-cancel" onClick={finish}>I'll explore on my own</button></div>
      </> : <>
        <button className="mn-primary w-full" onClick={() => setChoose(true)}>Get started</button>
        <button className="mn-form-cancel w-full" onClick={finish}>Skip</button>
      </>}
    </div>
  </ModalSheet>;
}

export function EmptyJournal({ userId, onStart }: { userId: string | null; onStart: (mode: StartMode) => void }) {
  const navigate = useNavigate();
  return <section className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-movenotes-border bg-movenotes-surface p-5 dark:bg-amber-900 dark:text-primary-text">
    <div className="text-center">
      <IconNotebook aria-hidden="true" className="mx-auto mb-2 text-movenotes-primary" />
      <h2 className="font-playfair text-2xl italic">Every journal starts somewhere.</h2>
      <p className="mt-2 text-sm">A walk, a ride, a dance, a quiet moment. Whatever movement means to you.</p>
    </div>
    <button className="mn-primary w-full" onClick={() => onStart("log")}>Log an activity</button>
    {canStartRecording() && <button className="min-h-11 w-full rounded-full border border-movenotes-border" onClick={() => onStart("record")}>Record an activity</button>}
    <ProviderActions userId={userId} onNavigate={provider => navigate(`/settings/connections#${provider}`)} />
  </section>;
}
