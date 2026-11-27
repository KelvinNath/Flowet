"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { flowDetailSchema, flowStatsSchema, type FlowDetail, type FlowStats } from "@flowlet/shared";
import { CurlExample } from "../../../components/curl-example";
import { ErrorMessage, Loading } from "../../../components/messages";
import { RunHistory } from "../../../components/run-history";
import { TestEvent } from "../../../components/test-event";
import { ApiRequestError, requestEmpty, requestParsed } from "../../../lib/api";

export default function FlowDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const [flow, setFlow] = useState<FlowDetail | null>(null);
  const [stats, setStats] = useState<FlowStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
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
      <p>
        <Link href="/flows">Back to flows</Link>
      </p>
      {!ready && !error ? <Loading label="Loading flow…" /> : null}
      {error ? <ErrorMessage message={error} onRetry={() => load()} /> : null}
      {ready && stats ? (
        <>
          <h1>{ready.name}</h1>
          <p>{ready.description ?? "No description"}</p>
          <p>{ready.enabled ? "Enabled" : "Disabled"}</p>
          <div className="actions">
            <Link className="button" href={`/flows/${ready.id}/edit`}>
              Edit
            </Link>
            <button type="button" onClick={() => void setEnabled(!ready.enabled)}>
              {ready.enabled ? "Disable" : "Enable"}
            </button>
            <button type="button" onClick={() => void remove()}>
              Delete
            </button>
          </div>
          {actionError ? <p className="error" role="alert">{actionError}</p> : null}

          <h2>Steps</h2>
          {ready.steps.length === 0 ? <p>This flow has no steps.</p> : (
            <ol>
              {ready.steps.map((step, index) => (
                <li key={`${step.type}-${index}`}>
                  <pre>{JSON.stringify(step, null, 2)}</pre>
                </li>
              ))}
            </ol>
          )}

          <CurlExample flowId={ready.id} secret={ready.webhookSecret} />
          <p className="label">Webhook secret</p>
          <p>{ready.webhookSecret}</p>

          <h2>Statistics</h2>
          <dl>
            <dt>Total</dt>
            <dd>{stats.total}</dd>
            <dt>Success</dt>
            <dd>{stats.success}</dd>
            <dt>Failed</dt>
            <dd>{stats.failed}</dd>
            <dt>Filtered</dt>
            <dd>{stats.filtered}</dd>
            <dt>Average duration</dt>
            <dd>{stats.avgDurationMs === null ? "—" : `${stats.avgDurationMs} ms`}</dd>
            <dt>Last run</dt>
            <dd>{stats.lastRunAt ? new Date(stats.lastRunAt).toLocaleString() : "—"}</dd>
          </dl>

          <TestEvent
            flowId={ready.id}
            secret={ready.webhookSecret}
            onSent={() => {
              setRefreshToken((current) => current + 1);
              void reloadStats();
            }}
          />
          <RunHistory flowId={ready.id} refreshToken={refreshToken} />
        </>
      ) : null}
    </main>
  );
}
