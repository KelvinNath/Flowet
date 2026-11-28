import type { RunStatus, StepStatus } from "@flowlet/shared";

type Tone = "success" | "failed" | "filtered" | "skipped" | "enabled" | "disabled";

const tones: Record<Tone, string> = {
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  filtered: "bg-amber-50 text-amber-800 ring-amber-200",
  skipped: "bg-slate-100 text-slate-600 ring-slate-200",
  enabled: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  disabled: "bg-slate-100 text-slate-600 ring-slate-200",
};

const labels: Record<Tone, string> = {
  success: "Success",
  failed: "Failed",
  filtered: "Filtered",
  skipped: "Skipped",
  enabled: "Enabled",
  disabled: "Disabled",
};

export function StatusBadge({ tone }: { tone: Tone }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>
      {labels[tone]}
    </span>
  );
}

export function RunStatusBadge({ status }: { status: RunStatus | StepStatus }) {
  return <StatusBadge tone={status} />;
}
