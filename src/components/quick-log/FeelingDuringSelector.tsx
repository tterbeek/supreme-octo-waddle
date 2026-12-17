import {
  Frown,
  Laugh,
  Meh,
  Smile,
  type LucideIcon,
} from "lucide-react";
import type { FeelingDuring } from "../../lib/feelings";

type Option<T extends string> = { value: T; label: string; Icon: LucideIcon };

const DURING_OPTIONS: Option<FeelingDuring>[] = [
  { value: "sad", label: "Struggling", Icon: Frown },
  { value: "neutral", label: "Neutral", Icon: Meh },
  { value: "smile", label: "Flowing", Icon: Smile },
  { value: "happy", label: "Energized", Icon: Laugh },
];

const ACCENT_CLASS = "text-[#E88359]";

function FeelingRow<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint: string;
  value: T | null;
  options: Option<T>[];
  onChange: (value: T) => void;
}) {
  const selectedOption = options.find((option) => option.value === value);
  const selectedIndex = value == null ? -1 : options.findIndex((option) => option.value === value);

  return (
    <div role="group" aria-label={`Feeling ${label.toLowerCase()}`} className="grid gap-1.5 md:grid-cols-[6.5rem_minmax(0,1fr)] md:gap-2 md:items-start">
      <div className="pt-1.5">
        <div className="text-left text-sm text-gray-600">
          {label} <span className="text-[11px] text-gray-400/90">{hint}</span>
        </div>
      </div>

      <div>
        <div className="grid grid-cols-4 gap-3">
          {options.map(({ value: optionValue, label: optionLabel, Icon }) => {
            const active = value === optionValue;

            return (
              <button
                key={optionValue}
                type="button"
                aria-label={`${label}: ${optionLabel}`}
                aria-pressed={active}
                onClick={() => onChange(optionValue)}
                className={`min-w-0 rounded-2xl border px-1 py-3 text-center transition duration-150 active:scale-[0.98] ${
                  active
                    ? "scale-[1.06] border-[#EEDFD2] bg-[#FBF4EE] shadow-[0_0_0_1px_rgba(238,223,210,0.45)]"
                    : "border-[#F1ECE5] bg-[#FCFAF7]"
                }`}
              >
                <div className="flex justify-center">
                  <Icon
                    style={{ maxWidth: "100%", width: 32, height: 32 }}
                    className={`h-8 w-8 transition-all duration-150 ${
                      active ? `${ACCENT_CLASS} scale-[1.08]` : "text-[#9EA8B5]"
                    }`}
                    strokeWidth={1.8}
                  />
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid min-h-2 grid-cols-4 gap-3">
          {selectedOption ? (
            <div
              className="flex justify-center"
              style={{ gridColumnStart: selectedIndex + 1 }}
            >
              <p className={`text-xs font-medium ${ACCENT_CLASS}`}>
                {selectedOption.label}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function FeelingDuringSelector({ value, onChange }: {
  value: FeelingDuring | null;
  onChange: (value: FeelingDuring | null) => void;
}) {
  return (
    <div className="w-full space-y-2">
      <p className="text-sm font-medium">How did it feel?</p>
      <FeelingRow label="During" hint="in the moment" value={value}
        options={DURING_OPTIONS} onChange={onChange} />
      {value && <button type="button" className="min-h-11 text-sm underline" onClick={() => onChange(null)}>Clear feeling</button>}
    </div>
  );
}
