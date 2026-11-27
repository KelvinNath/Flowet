"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { runListResponseSchema, runStatusSchema, type RunSummary } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../lib/api";
import { Empty, ErrorMessage, Loading } from "./messages";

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
  }, [flowId, status, cursor, refreshToken]);

  return (
    <section>
      <h2>Run history</h2>
      <label htmlFor="run-status">Status</label>
      <select
        id="run-status"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
      >
        {statuses.map((value) => (
          <option key={value || "all"} value={value}>
            {value === "" ? "All" : value}
          </option>
        ))}
      </select>
      {loading ? <Loading label="Loading runs…" /> : null}
      {error ? <ErrorMessage message={error} /> : null}
      {!loading && !error && items?.length === 0 ? <Empty>No runs yet.</Empty> : null}
      {!loading && !error && items && items.length > 0 ? (
        <ul className="run-list plain">
          {items.map((run) => (
            <li key={run.id}>
              <Link href={`/runs/${run.id}`}>{run.status}</Link>
              <p className="muted">
                {formatTime(run.startedAt)} · {run.durationMs} ms
                {run.error ? ` · ${run.error}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="pager">
        <button type="button" onClick={() => setPage((current) => current - 1)} disabled={page === 0}>
          Previous
        </button>
        <button
          type="button"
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
        </button>
      </div>
    </section>
  );
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
