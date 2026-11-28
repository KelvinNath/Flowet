import Link from "next/link";
import type { FlowListItem } from "@flowlet/shared";
import { RunStatusBadge, StatusBadge } from "./status-badge";

export function FlowCard({
  flow,
  runCount,
}: {
  flow: FlowListItem;
  runCount: number | null | undefined;
}) {
  return (
    <article className="relative rounded-[14px] border border-line bg-white p-4 shadow-sm hover:border-brand/30">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <FlowMark name={flow.name} />
          <Link href={`/flows/${flow.id}`} className="font-medium text-ink after:absolute after:inset-0 hover:text-brand">
            {flow.name}
          </Link>
        </div>
        <StatusBadge tone={flow.enabled ? "enabled" : "disabled"} />
      </div>
      <p className="mt-1 text-sm text-muted">{flow.description ?? "No description"}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-muted">Latest</span>
        {flow.latestRunStatus ? (
          <RunStatusBadge status={flow.latestRunStatus} />
        ) : (
          <span className="text-muted">No runs</span>
        )}
        <span className="text-muted">Runs {formatCount(runCount)}</span>
      </div>
    </article>
  );
}

export function FlowMark({ name }: { name: string }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-violet-50 text-xs font-semibold text-brand">
      {letters || "F"}
    </span>
  );
}

export function formatCount(runCount: number | null | undefined): string {
  if (runCount === undefined) {
    return "…";
  }
  if (runCount === null) {
    return "—";
  }
  return String(runCount);
}
