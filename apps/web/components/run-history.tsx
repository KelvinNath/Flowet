"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { runListResponseSchema, runStatusSchema, type RunSummary } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../lib/api";
import { Button } from "./ui/button";
import { fieldClass } from "./ui/field";
import { RunStatusBadge } from "./ui/status-badge";
import { EmptyState, ErrorState, LoadingState } from "./ui/states";

const statuses = ["", ...runStatusSchema.options];

export function RunHistory({
  flowId,
  refreshToken,
}: {
  flowId: string;
  refreshToken: number;
}) {
  const [status, setStatus] = useState("");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RunSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const cursor = cursors[page] ?? null;

  useEffect(() => {
    setPage(0);
    setCursors([null]);
  }, [status, refreshToken]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (status) {
      params.set("status", status);
    }
    if (cursor) {
      params.set("cursor", cursor);
    }
    const query = params.toString();
    setLoading(true);
    setError(null);
    void requestParsed(
      `/api/flows/${flowId}/runs${query.length > 0 ? `?${query}` : ""}`,
      runListResponseSchema,
      { signal: controller.signal },
    )
      .then((response) => {
        setItems(response.items);
        setNextCursor(response.nextCursor);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught instanceof ApiRequestError ? caught.message : "Could not load runs");
        setLoading(false);
      });
    return () => controller.abort();
  }, [flowId, status, cursor, refreshToken, attempt]);

  return (
    <section className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="text-sm font-semibold text-ink">Run history</h2>
        <div className="min-w-0 sm:w-48">
          <label htmlFor="run-status" className="mb-1.5 block text-sm font-medium text-ink">
            Status
          </label>
          <select
            id="run-status"
            className={fieldClass}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {statuses.map((value) => (
              <option key={value || "all"} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {loading ? <LoadingState label="Loading runs…" /> : null}
        {error ? <ErrorState message={error} onRetry={() => setAttempt((current) => current + 1)} /> : null}
        {!loading && !error && items?.length === 0 ? <EmptyState>No runs yet.</EmptyState> : null}
        {!loading && !error && items && items.length > 0 ? (
          <ul className="divide-y divide-line">
            {items.map((run) => (
              <li key={run.id}>
                <Link
                  href={`/runs/${run.id}`}
                  className="flex flex-col gap-1 rounded-[10px] px-2 py-3 hover:bg-canvas sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatRelative(run.startedAt)}</p>
                    <p className="text-xs text-muted" title={formatTime(run.startedAt)}>
                      {formatTime(run.startedAt)} · {run.durationMs} ms
                      {run.error ? ` · ${run.error}` : ""}
                    </p>
                  </div>
                  <RunStatusBadge status={run.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 max-[375px]:[&>button]:w-full">
        <p className="mr-auto text-sm text-muted">Page {page + 1}</p>
        <Button onClick={() => setPage((current) => current - 1)} disabled={page === 0}>
          Previous
        </Button>
        <Button
          onClick={() => {
            if (!nextCursor) {
              return;
            }
            setCursors((current) => {
              const next = current.slice(0, page + 1);
              next.push(nextCursor);
              return next;
            });
            setPage((current) => current + 1);
          }}
          disabled={!nextCursor}
        >
          Next
        </Button>
      </div>
    </section>
  );
}

function statusLabel(value: string): string {
  if (value === "success") {
    return "Success";
  }
  if (value === "failed") {
    return "Failed";
  }
  if (value === "filtered") {
    return "Filtered";
  }
  return "All";
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function formatRelative(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 60) {
    return format.format(seconds, "second");
  }
  if (abs < 3600) {
    return format.format(Math.round(seconds / 60), "minute");
  }
  if (abs < 86400) {
    return format.format(Math.round(seconds / 3600), "hour");
  }
  if (abs < 86400 * 30) {
    return format.format(Math.round(seconds / 86400), "day");
  }
  return formatTime(value);
}
