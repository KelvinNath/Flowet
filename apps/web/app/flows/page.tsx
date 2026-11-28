"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { flowListResponseSchema, flowStatsSchema, type FlowListItem } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../../lib/api";
import { buttonClass } from "../../components/ui/button";
import { fieldClass } from "../../components/ui/field";
import { FlowCard, FlowMark, formatCount } from "../../components/ui/flow-card";
import { Icon } from "../../components/ui/icons";
import { PageHeader } from "../../components/ui/page-header";
import { StatCard } from "../../components/ui/stat-card";
import { RunStatusBadge, StatusBadge } from "../../components/ui/status-badge";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/states";

export default function FlowsPage() {
  const [flows, setFlows] = useState<FlowListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [runCounts, setRunCounts] = useState<Record<string, number | null>>({});
  const [countsReady, setCountsReady] = useState(false);
  const [query, setQuery] = useState("");
  const [enabledFilter, setEnabledFilter] = useState<"all" | "enabled" | "disabled">("all");

  function load() {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void requestParsed("/api/flows", flowListResponseSchema, { signal: controller.signal })
      .then((response) => {
        setFlows(response.flows);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught instanceof ApiRequestError ? caught.message : "Could not load flows");
        setLoading(false);
      });
    return controller;
  }

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!flows) {
      return;
    }
    if (flows.length === 0) {
      setRunCounts({});
      setCountsReady(true);
      return;
    }
    const controller = new AbortController();
    setCountsReady(false);
    void Promise.all(
      flows.map(async (flow) => {
        try {
          const stats = await requestParsed(`/api/flows/${flow.id}/stats`, flowStatsSchema, {
            signal: controller.signal,
          });
          return [flow.id, stats.total] as const;
        } catch (caught) {
          if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
          }
          return [flow.id, null] as const;
        }
      }),
    )
      .then((pairs) => {
        setRunCounts(Object.fromEntries(pairs));
        setCountsReady(true);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
      });
    return () => controller.abort();
  }, [flows]);

  const enabled = flows?.filter((flow) => flow.enabled).length ?? 0;
  const visible = flows?.filter((flow) => {
    const needle = query.trim().toLowerCase();
    const matchesQuery =
      needle.length === 0 ||
      flow.name.toLowerCase().includes(needle) ||
      (flow.description ?? "").toLowerCase().includes(needle);
    const matchesEnabled =
      enabledFilter === "all" ||
      (enabledFilter === "enabled" ? flow.enabled : !flow.enabled);
    return matchesQuery && matchesEnabled;
  });

  return (
    <main>
      <PageHeader
        title="Flows"
        description="Webhook automations and their latest results."
        actions={
          <Link className={buttonClass("primary")} href="/flows/new">
            <Icon name="plus" />
            New flow
          </Link>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Total flows" value={flows ? String(flows.length) : "…"} tone="brand" />
        <StatCard label="Enabled" value={flows ? String(enabled) : "…"} tone="success" />
        <StatCard label="Total runs" value={totalRuns(flows, runCounts, countsReady)} tone="warning" />
      </div>
      {loading ? <LoadingState label="Loading flows…" /> : null}
      {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
      {!loading && !error && flows?.length === 0 ? (
        <EmptyState>No flows yet. Create one to get a webhook URL.</EmptyState>
      ) : null}
      {!loading && !error && flows && flows.length > 0 ? (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="sr-only" htmlFor="flow-search">
              Search flows
            </label>
            <input
              id="flow-search"
              className={`${fieldClass} sm:max-w-xs`}
              value={query}
              placeholder="Search name or description"
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
              <FilterChip current={enabledFilter} value="all" onSelect={setEnabledFilter} label="All" />
              <FilterChip current={enabledFilter} value="enabled" onSelect={setEnabledFilter} label="Enabled" />
              <FilterChip current={enabledFilter} value="disabled" onSelect={setEnabledFilter} label="Disabled" />
            </div>
          </div>
          {visible && visible.length === 0 ? (
            <EmptyState>No flows match this search.</EmptyState>
          ) : null}
          <div className="space-y-3 lg:hidden">
            {visible?.map((flow) => (
              <FlowCard key={flow.id} flow={flow} runCount={countFor(flow.id, runCounts, countsReady)} />
            ))}
          </div>
          <div className={`hidden overflow-hidden rounded-[12px] border border-line bg-white shadow-sm lg:block ${visible && visible.length === 0 ? "lg:hidden" : ""}`}>
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Latest run</th>
                  <th className="px-4 py-3 font-medium">Runs</th>
                </tr>
              </thead>
              <tbody>
                {visible?.map((flow) => (
                  <tr key={flow.id} className="relative border-b border-line last:border-0 hover:bg-canvas/70">
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-3">
                        <FlowMark name={flow.name} />
                        <Link href={`/flows/${flow.id}`} className="text-ink after:absolute after:inset-0 hover:text-brand">
                          {flow.name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">{flow.description ?? "No description"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={flow.enabled ? "enabled" : "disabled"} />
                    </td>
                    <td className="px-4 py-3">
                      {flow.latestRunStatus ? (
                        <RunStatusBadge status={flow.latestRunStatus} />
                      ) : (
                        <span className="text-muted">No runs</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink">{formatCount(countFor(flow.id, runCounts, countsReady))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </main>
  );
}

function FilterChip({
  current,
  value,
  label,
  onSelect,
}: {
  current: "all" | "enabled" | "disabled";
  value: "all" | "enabled" | "disabled";
  label: string;
  onSelect: (value: "all" | "enabled" | "disabled") => void;
}) {
  const selected = current === value;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(value)}
      className={
        selected
          ? "rounded-full bg-gradient-to-r from-brand to-brand-2 px-3 py-1.5 text-sm font-medium text-white"
          : "rounded-full border border-line bg-white px-3 py-1.5 text-sm font-medium text-muted hover:text-ink"
      }
    >
      {label}
    </button>
  );
}

function countFor(
  id: string,
  runCounts: Record<string, number | null>,
  countsReady: boolean,
): number | null | undefined {
  if (!countsReady) {
    return undefined;
  }
  return id in runCounts ? runCounts[id] : null;
}

function totalRuns(
  flows: FlowListItem[] | null,
  runCounts: Record<string, number | null>,
  countsReady: boolean,
): string {
  if (!flows || !countsReady) {
    return "…";
  }
  if (flows.length === 0) {
    return "0";
  }
  let sum = 0;
  let known = false;
  for (const flow of flows) {
    const count = runCounts[flow.id];
    if (typeof count === "number") {
      sum += count;
      known = true;
    }
  }
  return known ? String(sum) : "—";
}
