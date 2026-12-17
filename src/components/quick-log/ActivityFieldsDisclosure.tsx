import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export default function ActivityFieldsDisclosure({ label, summary, children, onOpen, accessibleLabel }: {
  label: string;
  summary?: string;
  children: ReactNode;
  onOpen?: () => void;
  accessibleLabel?: string;
}) {
  return <details className="group pb-2" onToggle={event => {
    if (event.currentTarget.open) onOpen?.();
  }}>
    <summary aria-label={accessibleLabel} className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-gray-800">
      <span className="text-sm font-medium">{label}{summary && <span className="block text-xs font-normal text-movenotes-muted">{summary}</span>}</span>
      <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-gray-500 motion-safe:transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-3 pt-3">{children}</div>
  </details>;
}
