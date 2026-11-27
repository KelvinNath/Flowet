"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { flowListResponseSchema, type FlowListItem } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../../lib/api";
import { Empty, ErrorMessage, Loading } from "../../components/messages";

export default function FlowsPage() {
  const [flows, setFlows] = useState<FlowListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <main>
      <h1>Flows</h1>
      <div className="actions">
        <Link className="button" href="/flows/new">
          New flow
        </Link>
      </div>
      {loading ? <Loading label="Loading flows…" /> : null}
      {error ? <ErrorMessage message={error} onRetry={() => load()} /> : null}
      {!loading && !error && flows?.length === 0 ? (
        <Empty>No flows yet. Create one to get a webhook URL.</Empty>
      ) : null}
      {!loading && !error && flows && flows.length > 0 ? (
        <ul className="flow-list">
          {flows.map((flow) => (
            <li key={flow.id}>
              <Link href={`/flows/${flow.id}`}>{flow.name}</Link>
              {flow.description ? <p className="muted">{flow.description}</p> : null}
              <p>
                {flow.enabled ? "Enabled" : "Disabled"}
                {" · "}
                {flow.latestRunStatus ?? "No runs"}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
