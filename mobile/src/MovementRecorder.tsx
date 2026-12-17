import { lazy, Suspense, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import "./recorder-layout.css";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { IconMapPin, IconStopwatch } from "@tabler/icons-react";
import ModalSheet from "../../src/components/ModalSheet";
import { FormActions } from "../../src/components/forms/FormLayout";
import AddActivityForm from "../../src/features/activities/AddActivityForm";
import { ACTIVITY_TYPES } from "../../src/config/activityTypes";
import { canRecord, defaultRecordingGps, elapsedRecordingTime, makeGpx, previewRoute, recording, routeSegments, type Recording, type Sample } from "./recording-service";
import { RecordingDraftContext, type RecordingDraft } from "./recording-save";
import { generateRecordingTitle } from "./recording-title";

const LiveRecordingMap = lazy(() => import("./LiveRecordingMap"));

function RoutePreview({ points }: { points: Sample[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !points.length) return;
    ctx.clearRect(0, 0, 600, 240);
    const origin = points[0];
    const xScale = Math.cos(origin[0] * Math.PI / 180);
    const project = ([lat, lng]: Sample) => [((lng - origin[1] + 540) % 360 - 180) * xScale, origin[0] - lat];
    const coordinates = points.map(project);
    const xs = coordinates.map(p => p[0]), ys = coordinates.map(p => p[1]);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const width = Math.max(...xs) - minX, height = Math.max(...ys) - minY;
    const scale = Math.min(544 / Math.max(width, 0.00001), 184 / Math.max(height, 0.00001));
    ctx.strokeStyle = ctx.fillStyle = "#5A7A69";
    ctx.lineWidth = 5;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const segment of routeSegments(points)) {
      ctx.beginPath();
      segment.forEach((point, index) => {
        const [px, py] = project(point);
        const x = 300 + (px - minX - width / 2) * scale;
        const y = 120 + (py - minY - height / 2) * scale;
        if (!index) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if (segment.length === 1) ctx.arc(x, y, 4, 0, 2 * Math.PI);
      });
      if (segment.length === 1) ctx.fill(); else ctx.stroke();
    }
  }, [points]);
  return <canvas ref={canvas} width={600} height={240} className="w-full rounded-xl bg-warm-100"
    role="img" aria-label="Recorded route on an offline preview" />;
}

/** Restore the active recorder on launch and whenever the native app returns. */
export function useRecorderRecovery(owner: string | null, menuOpen: boolean,
  reopen: Dispatch<SetStateAction<string | null>>, closeMenu: (open: boolean) => void) {
  const [recovery, setRecovery] = useState<{ owner: string; type: string }>();
  useEffect(() => {
    if (!owner || !canRecord()) return;
    let current = true;
    const restore = async () => {
      const { session } = await recording.snapshot({ owner });
      if (!current) return;
      setRecovery(session ? { owner, type: session.type } : undefined);
      if (session?.status === "recording" || session?.status === "paused") {
        reopen(previous => previous ?? session.type);
        closeMenu(false);
      }
    };
    const check = () => void restore().catch(() => {});
    check();
    window.addEventListener("focus", check);
    return () => {
      current = false;
      window.removeEventListener("focus", check);
    };
  }, [owner, menuOpen, reopen, closeMenu]);
  return recovery && recovery.owner === owner ? recovery.type : undefined;
}

function RecordingMetrics({ session, sampledAt }: { session: Recording; sampledAt: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (session.status !== "recording") return;
    const refresh = () => setNow(performance.now());
    refresh();
    const timer = window.setInterval(refresh, 200);
    return () => clearInterval(timer);
  }, [session.status, sampledAt]);
  const elapsed = session.durationMs + (session.status === "recording" ? Math.max(0, now - sampledAt) : 0);
  return <dl className="grid grid-cols-2 gap-3 tabular-nums">
    <div><dt className="text-sm text-movenotes-muted">Active time</dt><dd className="text-2xl font-semibold">{elapsedRecordingTime(elapsed)}</dd></div>
    {session.gps !== false && <div><dt className="text-sm text-movenotes-muted">Distance</dt><dd className="text-2xl font-semibold">{(session.meters / 1000).toFixed(1)} km</dd></div>}
  </dl>;
}

function RecordingMethod({ withGps, onChange }: { withGps: boolean; onChange: (value: boolean) => void }) {
  return <fieldset className="min-w-0">
    <legend className="mb-2 text-sm text-movenotes-muted">Recording method</legend>
    <div className="grid grid-cols-2 gap-2">
      {[
        { gps: true, label: "With GPS", description: "Route and distance", Icon: IconMapPin },
        { gps: false, label: "Without GPS", description: "Duration only", Icon: IconStopwatch },
      ].map(({ gps, label, description, Icon }) =>
        <label key={label} className="mn-recording-method">
          <input type="radio" name="recording-method" className="sr-only" checked={withGps === gps}
            onChange={() => onChange(gps)} />
          <Icon size={22} aria-hidden="true" />
          <span className="font-semibold">{label}</span>
          <span className="text-sm text-movenotes-muted">{description}</span>
        </label>
      )}
    </div>
  </fieldset>;
}

function RecordingDecision({ title, busy, onClose, children, mapBackdrop = false }: {
  title: string; busy: boolean; onClose: () => void; children: React.ReactNode; mapBackdrop?: boolean;
}) {
  return <ModalSheet title={title} presentation="fullscreen" sheetClassName={`mn-recorder-decision${mapBackdrop ? " mn-recorder-decision-map" : ""}`}
    busy={busy} onClose={onClose}>
    {children}
  </ModalSheet>;
}

export default function MovementRecorder({ owner, initialType, onClose, onLogged }: {
  owner: string; initialType: string; onClose: () => void; onLogged: (id: string) => void;
}) {
  const [session, setSession] = useState<Recording>();
  const [points, setPoints] = useState<Sample[]>([]);
  const [other, setOther] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [discard, setDiscard] = useState(false);
  const [draft, setDraft] = useState<RecordingDraft>();
  const [sampledAt, setSampledAt] = useState(0);
  const [warmPoint, setWarmPoint] = useState<Sample>();
  const [withGps, setWithGps] = useState(() => defaultRecordingGps(initialType));
  const runningCommand = useRef(false);
  const revision = useRef(0);
  const activeType = session?.type ?? initialType;

  const receive = (next: Awaited<ReturnType<typeof recording.snapshot>>) => {
    setSampledAt(performance.now());
    setSession(next.session);
    if (!next.session) {
      const { warmPosition, warmFix } = next;
      // This marker is for the preview only. Quick Log and GPX use session points.
      setWarmPoint(warmPosition && warmFix ? [...warmPosition, warmFix, 0] : undefined);
    }
    setPoints(next.points ?? []);
    setOther(!!next.otherAccount);
    setReady(true);
  };

  useEffect(() => {
    let stopped = false;
    let pending = false;
    const update = async () => {
      if (document.hidden || runningCommand.current || pending) return;
      pending = true;
      const request = revision.current;
      try {
        const result = await recording.snapshot({ owner });
        if (!stopped && revision.current === request) {
          receive(result);
          setError(previous => previous === "Could not read the recording." ? "" : previous);
        }
      } catch {
        if (!stopped) setError("Could not read the recording.");
      } finally { pending = false; }
    };
    void update();
    const timer = window.setInterval(update, 2500);
    document.addEventListener("visibilitychange", update);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [owner]);

  async function run(action: () => Promise<void>) {
    if (runningCommand.current) return;
    runningCommand.current = true;
    revision.current++;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String((failure as { message?: string })?.message ?? "Could not update the recording.")); }
    finally { runningCommand.current = false; setBusy(false); }
  }

  const sessionId = session?.id;
  useEffect(() => {
    if (!ready || other || sessionId || !withGps) return;
    let active = true;
    void recording.warmup({ owner }).catch(failure => {
      if (active && !runningCommand.current) setError(failure?.message ?? "GPS could not start.");
    });
    return () => {
      active = false;
      void recording.cancelWarmup({ owner }).catch(() => {});
    };
  }, [owner, ready, other, sessionId, withGps]);

  const command = session && { owner, id: session.id };
  const underway = session?.status === "recording" || session?.status === "paused";
  const useGps = session ? session.gps !== false : withGps;
  const warmReady = Boolean(warmPoint && Date.now() - warmPoint[2] < 15000);
  const displayPoints = points.length > 0 ? points : warmPoint && (warmReady || underway) ? [warmPoint] : [];

  const discardRecording = () => void run(async () => {
    const target = draft ? { owner, id: draft.id } : command;
    if (!target) return;
    const result = await recording.discard(target);
    if (result.session || result.otherAccount) throw Error("The recording could not be discarded.");
    onClose();
  });
  const discardPrompt = discard && (
    <RecordingDecision title="Are you sure you want to discard activity?" busy={busy} onClose={() => setDiscard(false)}>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="mn-form-cancel no-underline" data-initial-focus onClick={() => setDiscard(false)}>No</button>
        <button type="button" className="mn-primary" onClick={discardRecording}>Discard</button>
      </div>
      {error && <p role="alert" className="mn-error mt-3">{error}</p>}
    </RecordingDecision>
  );

  if (draft) {
    const start = new Date(draft.startedAt);
    const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
    return <RecordingDraftContext.Provider value={draft}>
      <AddActivityForm initialType={activeType} initialDate={date} recordedMetrics={draft} onClose={() => setDiscard(true)} onLogged={id => {
        onClose();
        onLogged(id);
        void recording.discard({ owner, id: draft.id }).catch(() => {});
      }} />
      {discardPrompt}
    </RecordingDraftContext.Provider>;
  }

  if (session?.status === "finished" && command) {
    const save = () => void run(async () => {
      const saved = await recording.snapshot({ owner, all: true });
      if (saved.session?.id !== session.id || saved.session.status !== "finished") throw Error("Recording is unavailable.");
      const title = await generateRecordingTitle(session.type, session.startedAt, saved.points ?? []);
      const firstPoint = saved.points?.find(([lat, lon]) =>
        Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180);
      setDraft({
        startPoint: firstPoint ? { lat: firstPoint[0], lon: firstPoint[1] } : undefined,
        owner, id: session.id, startedAt: session.startedAt,
        distance: useGps ? Math.round(session.meters / 10) / 100 : null,
        duration: session.durationMs > 0 ? Math.max(1, Math.round(session.durationMs / 60000)) : 0,
        route: previewRoute(saved.points ?? []),
        title,
      });
    });
    const exportGpx = () => void run(async () => {
      const { points: full } = await recording.snapshot({ owner, all: true });
      if (!full?.length) return;
      const path = `movement-${command.id}.gpx`;
      const file = await Filesystem.writeFile({ path, data: makeGpx(full), directory: Directory.Cache, encoding: Encoding.UTF8 });
      // The receiving Android app may read the URI after the chooser returns.
      await Share.share({ title: "Export GPS route", files: [file.uri] });
    });
    const hasRoute = session.hasRoute || previewRoute(points);
    return <>
    {useGps && <div className="fixed inset-0 z-[99] flex flex-col overflow-hidden" aria-hidden="true">
      <Suspense fallback={<div className="h-full w-full bg-warm-100" />}>
        <LiveRecordingMap points={points} blurred fallback={points.length > 0 ? <RoutePreview points={points} /> : null} />
      </Suspense>
    </div>}
    <RecordingDecision title="Want to save activity?" busy={busy} onClose={onClose} mapBackdrop={useGps}>
      {useGps && !hasRoute && <p className="mb-3 text-center text-sm text-movenotes-muted">No GPS route was captured.</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="mn-form-cancel no-underline" onClick={discardRecording}>Discard</button>
        <button type="button" className="mn-primary" data-initial-focus onClick={save}>Save</button>
      </div>
      {points.length > 0 && <button type="button" className="mn-form-cancel mx-auto block" onClick={exportGpx}>Export GPX</button>}
      {error && <p role="alert" className="mn-error mt-3">{error}</p>}
    </RecordingDecision>
    </>;
  }

  const finish = () => void run(async () => {
    if (command) receive(await recording.finish(command));
  });
  const primary = () => void run(async () => {
    if (!session) receive(await recording.start({ owner, type: initialType, gps: withGps }));
    else if (session.status === "paused") receive(await recording.resume(command!));
    else if (session.status === "recording") receive(await recording.pause(command!));
  });
  const primaryLabel = !session ? "Start" : session.status === "paused" ? "Resume" : "Pause";

  return <><ModalSheet title="Record live activity" onClose={() => {
      if (underway) setDiscard(true);
      else onClose();
    }} {...(underway ? { closeLabel: "Discard recording" } : {})} busy={busy}
    presentation={underway ? "fullscreen" : "sheet"}
    sheetClassName={underway ? "mn-recorder-fullscreen" : undefined}>
    <div className={underway ? "flex min-h-full flex-1 flex-col" : "space-y-4"}>
    <div className={underway ? "space-y-2 px-5 py-3" : "space-y-4"}>
      {!ready && !error && <p role="status">Opening recorder…</p>}
      {other && <p>Switch to the account that started the recording to open it.</p>}
      {ready && !other && !session && <>
        <p className="font-semibold">{ACTIVITY_TYPES[activeType]?.label}</p>
        <RecordingMethod withGps={withGps} onChange={value => {
          setWithGps(value);
          setWarmPoint(undefined);
          setError("");
        }} />
      </>}
      {session && <div role="status" className="space-y-1 text-sm text-movenotes-muted">
        <p>{ACTIVITY_TYPES[activeType]?.label} · {
          session.status === "recording" ? "Recording"
          : session.interrupted ? "Recording recovered · paused" : "Paused"
        }</p>
        {useGps && session.status === "recording" && (
          Date.now() - session.lastFix < 25000
            ? <p>{session.hasRoute || previewRoute(points) ? "GPS ready · route captured" : "GPS ready · walk a little farther to capture a route"}</p>
            : <p>{session.receivingGps ? "GPS signal is weak. Try an open area." : "Waiting for GPS. Wait for GPS ready before moving."}</p>
        )}
      </div>}
      {!session && ready && !other && <>
        {useGps && <p role="status" className="text-sm text-movenotes-muted">
          {warmReady ? "GPS ready" : "Getting a GPS fix…"}
        </p>}
        <p className="text-sm text-movenotes-muted">You can lock your phone after tapping Start.</p>
      </>}
      {session && <RecordingMetrics session={session} sampledAt={sampledAt} />}
    </div>
    {useGps && (underway || (ready && !other && !session)) && (
      <div className={underway ? "flex min-h-0 flex-1" : "flex h-64 overflow-hidden rounded-xl"}>
        <Suspense fallback={<div className="flex min-h-0 flex-1 items-center bg-warm-100">
          {displayPoints.length > 0 && <RoutePreview points={displayPoints} />}
        </div>}>
          <LiveRecordingMap points={displayPoints}
            fallback={displayPoints.length > 0 ? <RoutePreview points={displayPoints} /> : null} />
        </Suspense>
      </div>
    )}
    <div className={underway ? "space-y-2 px-5 py-2" : "space-y-4"}>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
    </div>
    {ready && !other && (
      underway ? (
        <FormActions>
          <button type="button" disabled={busy} onClick={primary}>{primaryLabel}</button>
          <button type="button" disabled={busy} onClick={finish}>Finish</button>
        </FormActions>
      ) : (
        <FormActions><button type="button" disabled={busy} onClick={primary}>{primaryLabel}</button></FormActions>
      )
    )}
  </ModalSheet>{discardPrompt}</>;
}
