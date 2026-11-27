"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { runSchema, type Run } from "@flowlet/shared";
import { Empty, ErrorMessage, Loading } from "../../../components/messages";
import { ApiRequestError, requestParsed } from "../../../lib/api";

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
      <p>
        <Link href={ready ? `/flows/${ready.flowId}` : "/flows"}>Back to flow</Link>
      </p>
      {!ready && !error ? <Loading label="Loading run…" /> : null}
      {error ? <ErrorMessage message={error} onRetry={() => load()} /> : null}
      {ready ? (
        <>
          <h1>{ready.status}</h1>
          <dl>
            <dt>Duration</dt>
            <dd>{ready.durationMs} ms</dd>
            <dt>Started</dt>
            <dd>{formatTime(ready.startedAt)}</dd>
            <dt>Finished</dt>
            <dd>{formatTime(ready.finishedAt)}</dd>
            <dt>Error</dt>
            <dd>{ready.error ?? "—"}</dd>
          </dl>
          <h2>Payload</h2>
          <pre>{formatJson(ready.payload)}</pre>
          <h2>Steps</h2>
          {ready.steps.length === 0 ? <Empty>This run has no steps.</Empty> : (
            <ol className="timeline">
              {ready.steps.map((step) => (
                <li key={step.position} className="step">
                  <p>
                    {step.type} · {step.status} · {step.durationMs} ms
                  </p>
                  <p className="label">Input</p>
                  <pre>{formatJson(step.input)}</pre>
                  <p className="label">Output</p>
                  <pre>{formatJson(step.output)}</pre>
                  <p className="label">Error</p>
                  <p>{step.error ?? "—"}</p>
                </li>
              ))}
            </ol>
          )}
        </>
      ) : null}
    </main>
  );
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "null";
  } catch {
    return "Unable to display this value";
  }
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
