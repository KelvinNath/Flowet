"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { flowDetailSchema, flowStatsSchema, type FlowDetail, type FlowStats, type Step } from "@flowlet/shared";
import { CurlExample } from "../../../components/curl-example";
import { RunHistory } from "../../../components/run-history";
import { TestEvent } from "../../../components/test-event";
import { Button, buttonClass } from "../../../components/ui/button";
import { Breadcrumb, PageHeader } from "../../../components/ui/page-header";
import { StatCard } from "../../../components/ui/stat-card";
import { StatusBadge } from "../../../components/ui/status-badge";
import { StepCard } from "../../../components/ui/step-card";
import { EmptyState, ErrorState, LoadingState } from "../../../components/ui/states";
import { Tabs } from "../../../components/ui/tabs";
import { Icon } from "../../../components/ui/icons";
import { ApiRequestError, requestEmpty, requestParsed } from "../../../lib/api";

type DetailTab = "overview" | "history";

export default function FlowDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const [flow, setFlow] = useState<FlowDetail | null>(null);
  const [stats, setStats] = useState<FlowStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [secretVisible, setSecretVisible] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const ready = flow?.id === id ? flow : null;

  function load() {
    const controller = new AbortController();
    setError(null);
    void Promise.all([
      requestParsed(`/api/flows/${id}`, flowDetailSchema, { signal: controller.signal }),
      requestParsed(`/api/flows/${id}/stats`, flowStatsSchema, { signal: controller.signal }),
    ])
      .then(([loadedFlow, loadedStats]) => {
        setFlow(loadedFlow);
        setStats(loadedStats);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught instanceof ApiRequestError ? caught.message : "Could not load the flow");
      });
    return controller;
  }

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [id]);

  async function setEnabled(enabled: boolean) {
    if (!flow) {
      return;
    }
    setActionError(null);
    try {
      const updated = await requestParsed(`/api/flows/${flow.id}`, flowDetailSchema, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      setFlow(updated);
    } catch (caught) {
      setActionError(caught instanceof ApiRequestError ? caught.message : "Could not update the flow");
    }
  }

  async function remove() {
    if (!flow) {
      return;
    }
    if (!window.confirm(`Delete ${flow.name}? Run history is kept.`)) {
      return;
    }
    setActionError(null);
    try {
      await requestEmpty(`/api/flows/${flow.id}`, { method: "DELETE" });
      router.push("/flows");
    } catch (caught) {
      setActionError(caught instanceof ApiRequestError ? caught.message : "Could not delete the flow");
    }
  }

  async function reloadStats() {
    try {
      setStats(await requestParsed(`/api/flows/${id}/stats`, flowStatsSchema));
    } catch (caught) {
      setActionError(
        caught instanceof ApiRequestError ? caught.message : "Could not refresh statistics",
      );
    }
  }

  return (
    <main>
      {!ready && !error ? <LoadingState label="Loading flow…" /> : null}
      {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
      {ready && stats ? (
        <>
          <Breadcrumb items={[{ href: "/flows", label: "Flows" }, { label: ready.name }]} />
          <PageHeader
            title={ready.name}
            meta={<StatusBadge tone={ready.enabled ? "enabled" : "disabled"} />}
            description={ready.description ?? "No description"}
            actions={
              <>
                <Link className={buttonClass("primary")} href={`/flows/${ready.id}/edit`}>
                  Edit
                </Link>
                <Button onClick={() => void setEnabled(!ready.enabled)}>
                  {ready.enabled ? "Disable" : "Enable"}
                </Button>
                <Button variant="danger" onClick={() => void remove()}>
                  Delete
                </Button>
              </>
            }
          />
          {actionError ? (
            <p className="mb-4 text-sm text-red-700" role="alert">
              {actionError}
            </p>
          ) : null}
          <Tabs
            label="Flow sections"
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "history", label: "Run history" },
            ]}
            value={tab}
            onChange={setTab}
          />

          <div className={tab === "overview" ? "mt-6 space-y-6" : "hidden"}>
            <section>
              <h2 className="mb-3 text-sm font-semibold text-ink">Steps</h2>
              {ready.steps.length === 0 ? (
                <EmptyState>This flow has no steps.</EmptyState>
              ) : (
                <div className="space-y-3">
                  {ready.steps.map((step, index) => (
                    <StepCard key={`${step.type}-${index}`} index={index} type={step.type}>
                      <StepSummary step={step} />
                    </StepCard>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <CurlExample flowId={ready.id} secret={ready.webhookSecret} />
              <section className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
                <h2 className="text-sm font-semibold text-ink">Webhook secret</h2>
                <p className="mt-3 break-all font-mono text-sm text-ink">
                  {secretVisible ? ready.webhookSecret : maskSecret(ready.webhookSecret)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => setSecretVisible((current) => !current)}>
                    <Icon name={secretVisible ? "eye-off" : "eye"} />
                    {secretVisible ? "Hide secret" : "Show secret"}
                  </Button>
                  <Button
                    onClick={() => {
                      void navigator.clipboard.writeText(ready.webhookSecret).then(
                        () => {
                          setSecretCopied(true);
                          setActionError(null);
                        },
                        () => {
                          setSecretVisible(true);
                          setSecretCopied(false);
                          setActionError("Could not copy. The secret is shown so you can copy it manually.");
                        },
                      );
                    }}
                  >
                    <Icon name="copy" />
                    Copy secret
                  </Button>
                </div>
                {secretCopied ? (
                  <p className="mt-3 text-sm text-emerald-700" role="status">
                    Secret copied.
                  </p>
                ) : null}
              </section>
            </div>

            <section>
              <h2 className="mb-3 text-sm font-semibold text-ink">Statistics</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total" value={String(stats.total)} />
                <StatCard label="Successful" value={String(stats.success)} tone="success" />
                <StatCard label="Filtered" value={String(stats.filtered)} tone="warning" />
                <StatCard label="Failed" value={String(stats.failed)} tone="danger" />
              </div>
              <dl className="mt-4 grid gap-3 rounded-[12px] border border-line bg-white p-4 text-sm shadow-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">Average duration</dt>
                  <dd className="mt-1 text-ink">{stats.avgDurationMs === null ? "—" : `${stats.avgDurationMs} ms`}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">Last run</dt>
                  <dd className="mt-1 text-ink">{stats.lastRunAt ? new Date(stats.lastRunAt).toLocaleString() : "—"}</dd>
                </div>
              </dl>
            </section>

            <TestEvent
              flowId={ready.id}
              secret={ready.webhookSecret}
              onSent={() => {
                setRefreshToken((current) => current + 1);
                void reloadStats();
              }}
            />
          </div>

          <div className={tab === "history" ? "mt-6" : "hidden"}>
            <RunHistory flowId={ready.id} refreshToken={refreshToken} />
          </div>
        </>
      ) : null}
    </main>
  );
}

function StepSummary({ step }: { step: Step }) {
  if (step.type === "filter") {
    return (
      <p className="text-sm text-ink">
        <span className="text-muted">When </span>
        <span className="font-mono">{step.field}</span>
        <span className="text-muted"> {step.operator} </span>
        <span className="font-mono">{formatValue(step.value)}</span>
      </p>
    );
  }
  if (step.type === "transform") {
    return (
      <ul className="space-y-1 text-sm">
        {Object.entries(step.mapping).map(([output, path]) => (
          <li key={output} className="font-mono text-ink">
            {output} <span className="text-muted">←</span> {path}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p className="break-all text-sm text-ink">
      <span className="font-medium">{step.method}</span> <span className="font-mono">{step.url}</span>
    </p>
  );
}

function formatValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "—";
  }
}

function maskSecret(secret: string): string {
  return "•".repeat(Math.min(secret.length, 32));
}
