import { DiscoveryHint } from "../features/onboarding/DiscoveryHint";
import { useNavigate } from "react-router-dom";
import { ESTABLISHED_ACTIVITY_COUNT, restartWelcome } from "../features/onboarding/onboardingState";
import { PlusRow, PlusMark } from "../plus/PlusBrand";
import { PlusSheet } from "../plus/PlusSheet";
import { usePlus } from "../plus/context";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconAdjustmentsAlt, IconAi, IconDatabaseExport, IconFileShredder, IconLogout, IconReload, IconRulerMeasure, IconTemplate } from '@tabler/icons-react';
import {
  Check,
  ChevronRight,
  Dumbbell,
  Link2,
  Users,
  UserRound,
} from "lucide-react";
import ModalSheet from "../components/ModalSheet";
import FormPage from "../components/forms/FormPage";
import CompanionSettings from "../components/CompanionSettings";
import { fetchCompanionAccess } from "../services/companion.service";
import { supabase } from "../supabaseClient";
import { useUnitSystem } from "../contexts/UnitContext";

type UnitSystem = "metric" | "imperial";

type BaseRowProps = {
  children: ReactNode;
  className?: string;
  destructive?: boolean;
};

type ActionRowProps = {
  label: string;
  plusFeature?: boolean;
  badge?: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  icon?: ComponentType<{ className?: string }>;
  className?: string;
};

type LinkRowProps = {
  label: string;
  to: string;
  icon?: ComponentType<{ className?: string }>;
};

type InlineSettingRowProps = {
  label: string;
  icon?: ComponentType<{ className?: string }>;
  value: string;
  onClick?: () => void;
  disabled?: boolean;
};

const rowBaseClassName =
  "group flex w-full items-center rounded-[14px] px-4 text-left transition-colors duration-150 hover:bg-[#F6F0E7] active:bg-[#EFE8DE]";

function RowShell({
  children,
  className = "",
  destructive = false,
}: BaseRowProps) {
  return (
    <div
      className={`${rowBaseClassName} ${destructive ? "text-[#D64545]" : "text-[#1F2A24]"} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

function RowIcon({ icon: Icon }: { icon?: ComponentType<{ className?: string }> }) {
  if (!Icon) return null;
  return <Icon className="h-5 w-5 shrink-0 text-[#6F8A7E]" />;
}

function ActionRow({
  label,
  plusFeature,
  badge,
  onClick,
  disabled = false,
  destructive = false,
  icon,
  className,
}: ActionRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={plusFeature ? label + " · MoveNotes Plus" : label}
      className="block w-full disabled:cursor-not-allowed disabled:opacity-60"
    >
      <RowShell destructive={destructive} className={`min-h-[56px] ${className ?? ""}`}>
        <div className="flex w-full items-center gap-3">
          <RowIcon icon={icon} />
          <span className="flex-1 text-[16px] font-medium">{label}{plusFeature && <PlusMark />}</span>
          {badge && <span className="rounded-full border border-current/20 px-2 py-0.5 text-[11px] font-medium">{badge}</span>}
        </div>
      </RowShell>
    </button>
  );
}

function NavigationRow({ label, to, icon }: LinkRowProps) {
  return (
    <Link to={to} className="block w-full">
      <RowShell className="min-h-[56px]">
        <div className="flex w-full items-center gap-3">
          <RowIcon icon={icon} />
          <span className="flex-1 text-[16px] font-medium">{label}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA39D] transition-transform duration-150 group-active:translate-x-0.5" />
        </div>
      </RowShell>
    </Link>
  );
}

function InlineSettingRow({
  label,
  icon,
  value,
  onClick,
  disabled = false,
}: InlineSettingRowProps) {
  const content = (
    <div className="flex w-full items-center gap-3">
      <RowIcon icon={icon} />
      <span className="min-w-0 flex-1 text-[16px] font-medium text-[#1F2A24]">
        {label}
      </span>
      <span className="text-right text-[15px] font-normal text-[#6B746E]">
        {value}
      </span>
      {onClick ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA39D] transition-transform duration-150 group-active:translate-x-0.5" />
      ) : null}
    </div>
  );

  if (!onClick) {
    return <RowShell className="min-h-[52px]">{content}</RowShell>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="block w-full disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={label}
    >
      <RowShell className="min-h-[52px]">{content}</RowShell>
    </button>
  );
}

function UnitOption({
  label,
  description,
  selected,
  onClick,
  disabled,
}: {
  label: string;
  description: string;
  selected: boolean;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-4 text-left transition-colors duration-150 ${
        selected
          ? "border-[#C9D5CE] bg-[#EEF3F0]"
          : "border-[#E6DED1] bg-[#F8F3EB] hover:bg-[#F4EDE3] active:bg-[#EFE8DE]"
      } disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-medium text-[#1F2A24]">{label}</div>
        <div className="mt-1 text-[14px] text-[#6B746E]">{description}</div>
      </div>
      <div
        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
          selected ? "border-[#5A7A69] bg-[#5A7A69]" : "border-[#CBBEAB] bg-transparent"
        }`}
      >
        {selected ? <Check className="h-3 w-3 text-white" /> : null}
      </div>
    </button>
  );
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const [canDiscoverPreferences, setCanDiscoverPreferences] = useState(false);
  useEffect(() => {
    let current = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const owner = data.user.id;
      const state = await Promise.all([
        supabase.from("user_activity_types").select("activity_type", { count: "exact", head: true }).eq("user_id", owner),
        supabase.from("activity_preferences").select("activity_type", { count: "exact", head: true }).eq("user_id", owner),
        supabase.from("activities").select("id", { count: "exact", head: true }).eq("user_id", owner),
      ]);
      if (current && state.every(result => !result.error)) {
        const [types, prefs, activities] = state;
        setCanDiscoverPreferences(types.count === 0 && prefs.count === 0 && (activities.count ?? Infinity) < ESTABLISHED_ACTIVITY_COUNT);
      }
    });
    return () => { current = false; };
  }, []);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [savingUnit, setSavingUnit] = useState(false);
  const [unitError, setUnitError] = useState<string | null>(null);
  const [showUnitsSheet, setShowUnitsSheet] = useState(false);
  const [showCompanionSheet, setShowCompanionSheet] = useState(false);
  const { status: plus } = usePlus();
  const [showPlus, setShowPlus] = useState(false);
  const [companionAllowed, setCompanionAllowed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void fetchCompanionAccess().then((allowed) => { if (!cancelled) setCompanionAllowed(allowed); })
      .catch(() => { if (!cancelled) setCompanionAllowed(false); });
    return () => { cancelled = true; };
  }, []);
  const { unitSystem, setUnitSystem } = useUnitSystem();

  const unitLabel =
    savingUnit
      ? "Saving..."
      : unitSystem === "imperial"
      ? "Imperial (mi)"
      : "Metric (km)";

  const updateUnit = async (unit: UnitSystem) => {
    if (unit === unitSystem) {
      setShowUnitsSheet(false);
      return;
    }

    const previous = unitSystem;
    setUnitError(null);
    setUnitSystem(unit);
    setSavingUnit(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      const { error } = await supabase.from("user_preferences").upsert({
        user_id: user.id,
        unit_system: unit,
      });
      if (error) throw error;
      setShowUnitsSheet(false);
    } catch (err: any) {
      console.error("[Settings] Failed to update unit preference:", err?.message || err);
      setUnitSystem(previous);
      setUnitError("Couldn't save the unit preference. Please try again.");
    } finally {
      setSavingUnit(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      const { data, error } = await supabase
        .from("activities")
        .select("*")
        .eq("user_id", user.id)
        .order("date", { ascending: true });

      if (error) throw error;

      if (!data || data.length === 0) {
        setExportMessage("No activities to export yet.");
        setExporting(false);
        return;
      }

      const header = Object.keys(data[0] || {}).join(",");
      const rows = data
        .map((row) =>
          Object.values(row)
            .map((val) => JSON.stringify(val ?? ""))
            .join(",")
        )
        .join("\n");

      const csv = [header, rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = "movenotes-export.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export error:", err);
      setExportMessage("Could not export your data.");
    }

    setExporting(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };


  return (
    <>
      <FormPage title="Settings" backTo="/">
        {exportMessage && <p role="status" className="mn-help">{exportMessage}</p>}

        <div className="mt-5 space-y-5">
          {plus?.enabled && <PlusRow active={plus.active} onClick={() => setShowPlus(true)} />}

          <div className="space-y-1.5">
            <NavigationRow
              label="Activity preferences"
              to="/settings/activity-preferences"
              icon={IconAdjustmentsAlt}
            />
            {canDiscoverPreferences && !showPlus && <DiscoveryHint id="activity_preferences" onExplore={() => navigate("/settings/activity-preferences")} />}
            <NavigationRow label="Presets" to="/presets" icon={IconTemplate} />
            {showPlus && <PlusSheet close={() => setShowPlus(false)} />}
            <ActionRow
              label="Weekly Companion"
              icon={IconAi}
              badge={plus?.enabled ? undefined : "Premium"}
              plusFeature={plus?.enabled && !plus.active}
              disabled={!plus?.enabled && !companionAllowed}
              onClick={() => plus?.enabled && !plus.active ? setShowPlus(true) : setShowCompanionSheet(true)}
            />
          </div>

          <div className="space-y-1.5">
            <InlineSettingRow
              label="Units"
              icon={IconRulerMeasure}
              value={unitLabel}
              onClick={() => setShowUnitsSheet(true)}
              disabled={savingUnit}
            />
          </div>

          <div className="space-y-1.5">
            <NavigationRow label="Equipment" to="/settings/equipment" icon={Dumbbell} />
          </div>

          <div className="space-y-1.5">
            <NavigationRow label="Social circle" to="/settings/circle" icon={Users} />
          </div>

          <div className="space-y-1.5">
            <NavigationRow
              label="External connections"
              to="/settings/connections"
              icon={Link2}
            />
          </div>

          <div className="space-y-1.5">
            <ActionRow label="Restart onboarding" icon={IconReload} onClick={() => void restartWelcome()} />
          </div>

          <div className="space-y-1.5">
            <ActionRow
              label={exporting ? "Exporting..." : "Export data"}
              icon={IconDatabaseExport}
              onClick={handleExport}
              disabled={exporting}
            />

          </div>

          <section aria-labelledby="account-settings" className="space-y-1.5">
            <h2 id="account-settings" className="px-3 text-sm font-semibold">Account</h2>
            <NavigationRow label="Profile" to="/settings/profile" icon={UserRound} />
            <NavigationRow label="Delete account" to="/delete-account" icon={IconFileShredder} />
            <ActionRow label="Log out" icon={IconLogout} onClick={handleLogout} />
          </section>
        </div>
      </FormPage>

      {showCompanionSheet && <CompanionSettings onClose={() => setShowCompanionSheet(false)} />}
      {showUnitsSheet ? (
        <ModalSheet title="Units" busy={savingUnit} onClose={() => setShowUnitsSheet(false)} sheetClassName="max-w-md">
          <div className="px-1 pb-2">
            {unitError && <p role="alert" className="mn-error">{unitError}</p>}
            <p className="mt-2 text-[15px] text-[#6B746E]">
              Choose how distance is shown throughout MoveNotes.
            </p>
            <div className="mt-5 space-y-3">
              <UnitOption
                label="Metric (km)"
                description="Kilometres for distance-based activities."
                selected={unitSystem === "metric"}
                onClick={() => void updateUnit("metric")}
                disabled={savingUnit}
              />
              <UnitOption
                label="Imperial (mi)"
                description="Miles for distance-based activities."
                selected={unitSystem === "imperial"}
                onClick={() => void updateUnit("imperial")}
                disabled={savingUnit}
              />
            </div>
          </div>
        </ModalSheet>
      ) : null}
    </>
  );
}
