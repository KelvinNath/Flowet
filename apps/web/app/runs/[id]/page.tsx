"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { runSchema, type Run, type StepRecord } from "@flowlet/shared";
import { buttonClass } from "../../../components/ui/button";
import { JsonView } from "../../../components/ui/json-view";
import { Breadcrumb, PageHeader } from "../../../components/ui/page-header";
import { RunStatusBadge } from "../../../components/ui/status-badge";
import { stepLabel } from "../../../components/ui/step-card";
import { EmptyState, ErrorState, LoadingState } from "../../../components/ui/states";
import { Tabs } from "../../../components/ui/tabs";
import { ApiRequestError, requestParsed } from "../../../lib/api";

type StepPane = "input" | "output" | "error";

export default function RunPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = run?.id === id ? run : null;

  function load() {
    const controller = new AbortController();
    setError(null);
    void requestParsed(`/api/runs/${id}`, runSchema, { signal: controller.signal })
      .then((loaded) => {
        setRun(loaded);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught instanceof ApiRequestError ? caught.message : "Could not load the run");
      });
    return controller;
  }

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [id]);

  return (
    <main>
      {!ready && !error ? <LoadingState label="Loading run…" /> : null}
      {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
      {ready ? (
        <>
          <Breadcrumb
            items={[
              { href: "/flows", label: "Flows" },
              { href: `/flows/${ready.flowId}`, label: "Flow" },
              { label: "Run" },
            ]}
          />
          <PageHeader
            title="Run"
            description={ready.id}
            actions={
              <Link className={buttonClass("secondary")} href={`/flows/${ready.flowId}`}>
                Back to flow
              </Link>
            }
          />
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <RunStatusBadge status={ready.status} />
            <span className="text-sm text-muted">{ready.durationMs} ms</span>
          </div>
          <dl className="mb-6 grid gap-3 rounded-[12px] border border-line bg-white p-4 text-sm shadow-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Run ID</dt>
              <dd className="mt-1 break-all font-mono text-ink">{ready.id}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Flow</dt>
              <dd className="mt-1 break-all">
                <Link href={`/flows/${ready.flowId}`} className="font-mono text-brand hover:underline">
                  {ready.flowId}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Started</dt>
              <dd className="mt-1 text-ink">{formatTime(ready.startedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Finished</dt>
              <dd className="mt-1 text-ink">{formatTime(ready.finishedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Error</dt>
              <dd className="mt-1 text-ink">{ready.error ?? "—"}</dd>
            </div>
          </dl>

          <h2 className="mb-3 text-sm font-semibold text-ink">Payload</h2>
          <JsonView value={ready.payload} />

          <h2 className="mb-3 mt-6 text-sm font-semibold text-ink">Execution</h2>
          {ready.steps.length === 0 ? (
            <EmptyState>This run has no steps.</EmptyState>
          ) : (
            <ol className="relative space-y-4 border-l border-line pl-6">
              {ready.steps.map((step) => (
                <li key={step.position} className="relative">
                  <span
                    className={`absolute -left-[29px] top-4 h-3 w-3 rounded-full ring-4 ring-canvas ${markerClass(step.status)}`}
                  />
                  <StepTimeline step={step} />
                </li>
              ))}
            </ol>
          )}
        </>
      ) : null}
    </main>
  );
}

function StepTimeline({ step }: { step: StepRecord }) {
  const [pane, setPane] = useState<StepPane>("input");
  return (
    <article className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-ink">
          {step.position + 1}. {stepLabel(step.type)}
        </p>
        <RunStatusBadge status={step.status} />
        <span className="text-xs text-muted">{step.durationMs} ms</span>
      </div>
      <div className="mt-3">
        <Tabs
          label={`Step ${step.position + 1} details`}
          tabs={[
            { id: "input", label: "Input" },
            { id: "output", label: "Output" },
            { id: "error", label: "Error" },
          ]}
          value={pane}
          onChange={setPane}
        />
      </div>
      <div className="mt-3">
        {pane === "error" ? (
          <p className="text-sm text-ink">{step.error ?? "—"}</p>
        ) : (
          <JsonView value={pane === "input" ? step.input : step.output} />
        )}
      </div>
    </article>
  );
}

function markerClass(status: StepRecord["status"]): string {
  if (status === "success") {
    return "bg-emerald-600";
  }
  if (status === "failed") {
    return "bg-red-600";
  }
  return "bg-slate-400";
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
