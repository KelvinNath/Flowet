import type { ReactNode } from "react";
import type { StepType } from "@flowlet/shared";
import { Icon, type IconName } from "./icons";

const accents: Record<StepType, string> = {
  filter: "border-l-brand",
  transform: "border-l-brand-2",
  http_request: "border-l-slate-400",
};

const icons: Record<StepType, IconName> = {
  filter: "filter",
  transform: "transform",
  http_request: "http",
};

export function stepLabel(type: StepType): string {
  if (type === "http_request") {
    return "HTTP request";
  }
  if (type === "filter") {
    return "Filter";
  }
  return "Transform";
}

export function StepCard({
  index,
  type,
  children,
  actions,
}: {
  index: number;
  type: StepType;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className={`rounded-[12px] border border-line border-l-4 bg-white p-4 shadow-sm ${accents[type]}`}>
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-violet-50 text-brand">
          <Icon name={icons[type]} />
        </span>
        <div>
          <p className="text-xs text-muted">Step {index + 1}</p>
          <p className="text-sm font-medium text-ink">{stepLabel(type)}</p>
        </div>
      </div>
      {children}
      {actions ? <div className="mt-3 flex flex-wrap gap-2 max-[375px]:[&>button]:w-full">{actions}</div> : null}
    </section>
  );
}
