/** Adapt only the Capacitor build. Fail clearly if a shared integration point moves. */
export function adaptRecording(code, file, imports) {
  function replace(from, to) {
    if (!code.includes(from)) throw new Error(`Recorder integration needs updating in ${file}: ${from}`);
    code = code.replace(from, to);
  }
  if (file === "src/pages/Home.tsx") {
    replace("  const [imageActivityId,", `  const [recorderType, setRecorderType] = useState<string | null>(null);
  const [imageActivityId,`);
    replace("  const noteFlow = usePostLogNoteFlow();", `  const noteFlow = usePostLogNoteFlow();
  const resumeRecorder = useRecorderRecovery(userId, showAddSheet, setRecorderType, setShowAddSheet);`);
    replace("<AddBottomSheet\n", `<AddBottomSheet
          onRecordMovement={userId && canRecord() ? (typeId) => {
            setShowAddSheet(false);
            setRecorderType(typeId);
          } : undefined}
          resumeRecorderType={resumeRecorder}
          ownerId={userId}
`);
    replace("        {imageActivityId &&", `        {recorderType && userId && <MovementRecorder key={userId} owner={userId} initialType={recorderType}
          onClose={() => setRecorderType(null)}
          onLogged={activityId => {
            noteFlow.handleLogged(activityId);
            void refreshActivities();
          }}
        />}
        {imageActivityId &&`);
    return imports.home + code;
  }
  if (file === "src/components/AddBottomSheet.tsx") {
    replace("interface AddBottomSheetProps {", `interface AddBottomSheetProps {
  onRecordMovement?: (typeId: string) => void;
  resumeRecorderType?: string;
  ownerId?: string | null;
`);
    replace("  onSelectJournalEntry,\n", "  onSelectJournalEntry,\n  onRecordMovement,\n  resumeRecorderType,\n  ownerId,\n");
    replace("  const [showHidden,", `  const [choice, setChoice] = useState<"log" | "record" | null>(null);
  const reducedMotion = useReducedMotion();
  const [showHidden,`);
    replace("        setLoading(true);", `        const localTypes = ownerId ? getCachedUserActivityTypes(ownerId) : null;
        setActivityTypes(localTypes?.length ? normalizeUserActivityTypes(localTypes) : fallbackActivityTypes());
        setLoading(false);`);
    replace("  }, [activityTypes.length, open]);", "  }, [open, ownerId]);");
    replace("  const enabledActivities = useMemo(", `  useEffect(() => {
    if (!open) setChoice(null);
  }, [open]);

  const enabledActivities = useMemo(`);
    const menuStart = code.indexOf('    <ModalSheet title="Add to your journal"');
    const gridStart = code.indexOf("      {loading ? (", menuStart);
    const footerStart = code.indexOf('className="mt-6 w-full text-center', gridStart);
    const cancelStart = code.lastIndexOf("      <button", footerStart);
    if (menuStart < 0 || gridStart < 0 || footerStart < 0 || cancelStart < gridStart) {
      throw new Error("Recorder activity picker integration needs updating");
    }
    const grid = code.slice(gridStart, cancelStart).replaceAll(
      "() => onSelectActivity(activityType.id)",
      "() => (choice === 'record' ? onRecordMovement : onSelectActivity)?.(activityType.id)"
    );
    code = code.slice(0, menuStart) + `    <ModalSheet title={choice ? "Choose an activity type" : "Add to your journal"} onClose={onClose}>
      {!choice ? (
        <div className="space-y-2">
          <JournalAddAction icon={IconNotebook} label="Add journal entry" onClick={onSelectJournalEntry} />
          <JournalAddAction icon={IconPlus} label="Add activity" onClick={() => setChoice("log")} />
          {onRecordMovement && <JournalAddAction icon={IconPlayerRecord} label="Record live activity" onClick={() => {
            if (resumeRecorderType) onRecordMovement(resumeRecorderType);
            else setChoice("record");
          }} />}
        </div>
      ) : (
        <motion.div key={choice} initial={reducedMotion ? false : { x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.18 }}>
          <button type="button" autoFocus className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-movenotes-primary"
            onClick={() => { setShowHidden(false); setChoice(null); }}>
            <IconArrowLeft size={18} aria-hidden="true" /> Back
          </button>
` + grid + `        </motion.div>
      )}
    </ModalSheet>
  );
}

function JournalAddAction({ icon: Icon, label, onClick }: {
  icon: typeof IconNotebook; label: string; onClick: () => void;
}) {
  return <button type="button" onClick={onClick}
    className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-warm-200 bg-warm-100 px-4 py-3 text-left font-semibold transition active:scale-[0.99]">
    <Icon size={22} strokeWidth={1.7} className="shrink-0 text-movenotes-primary" aria-hidden="true" />
    <span className="flex-1">{label}</span>
    <IconChevronRight size={18} className="shrink-0 text-movenotes-muted" aria-hidden="true" />
  </button>;
}
`;
    return `import { motion, useReducedMotion } from "framer-motion";
import { IconNotebook, IconPlus, IconPlayerRecord, IconArrowLeft, IconChevronRight } from "@tabler/icons-react";
` + code;
  }
  if (file === "src/components/ModalSheet.tsx") {
    replace("  title: string;", "  title: string;\n  closeLabel?: string;");
    replace("ModalSheet({ title, titleContent, children,", "ModalSheet({ title, titleContent, closeLabel, children,");
    replace('aria-label={`Close ${title}`}', 'aria-label={closeLabel ?? `Close ${title}`}');
    return code;
  }
  if (file === "src/hooks/useQuickLogForm.tsx") {
    replace("  const [presets,", "  const recordingDraft = useRecordingDraft();\n  const [presets,");
    replace('const [title, setTitle] = useState(existingActivity?.title ?? "")', 'const [title, setTitle] = useState(recordingDraft?.title ?? existingActivity?.title ?? "")');
    replace("existingActivity?.distance_km ?? null", "recordingDraft?.distance ?? existingActivity?.distance_km ?? null");
    replace('useState(existingActivity?.duration_min != null', 'useState(recordingDraft ? String(recordingDraft.duration) : existingActivity?.duration_min != null');
    for (const [field, property] of [["Distance", "distance_km"], ["Duration", "duration_min"]]) {
      replace(`setShowOptional${field}(existingActivity?.${property} != null)`,
        `setShowOptional${field}(recordingDraft?.${field.toLowerCase()} != null || existingActivity?.${property} != null)`);
    }
    replace("      distanceKm == null &&", "      distanceKm == null &&\n      recordingDraft?.distance !== null &&");
    replace("      if (!existingActivity && initialPresets.length > 0)", "      if (!recordingDraft && !existingActivity && initialPresets.length > 0)");
    replace('    const { id: newActivityId, error } = existingActivity', '    const { id: newActivityId, error } = recordingDraft\n      ? await saveRecording(recordingDraft, saveInput)\n      : existingActivity');
    return imports.draft + code;
  }
  if (file === "src/features/activities/AddActivityForm.tsx") {
    replace("  const navigate = useNavigate();", "  const recordingDraft = useRecordingDraft();\n  const navigate = useNavigate();");
    // The recorder owns dismiss confirmation. The hook's close callback is used
    // after a successful save, while the sheet keeps the recorder's X handler.
    replace("    onClose,\n    onLogged,","    onClose: recordingDraft ? () => {} : onClose,\n    onLogged,");
    replace("        draft={{ title,", "        dirty={recordingDraft ? false : undefined}\n        draft={{ title,");
    replace("{!existingActivity && <PresetsBar", "{!recordingDraft && !existingActivity && <PresetsBar");
    return imports.draft + code;
  }
  return undefined;
}
