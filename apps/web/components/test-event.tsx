"use client";

import Link from "next/link";
import { useState } from "react";
import { webhookAcceptedResponseSchema } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../lib/api";
import { sampleEventBody } from "../lib/curl";
import { signRawBody } from "../lib/sign";
import { Button } from "./ui/button";
import { Field, fieldClass } from "./ui/field";

export function TestEvent({
  flowId,
  secret,
  onSent,
}: {
  flowId: string;
  secret: string;
  onSent: () => void;
}) {
  const [raw, setRaw] = useState(sampleEventBody);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<{ runId: string; status: string } | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    setError(null);
    setAccepted(null);
    try {
      JSON.parse(raw);
    } catch {
      setError("Event must be valid JSON. The text is sent exactly as written.");
      return;
    }
    setSending(true);
    try {
      const signature = await signRawBody(secret, raw);
      const accepted = await requestParsed(
        `/api/hooks/${flowId}`,
        webhookAcceptedResponseSchema,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-flowlet-signature": signature,
          },
          body: raw,
        },
      );
      setAccepted({ runId: accepted.runId, status: accepted.status });
      onSent();
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : "Could not send the event");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-ink">Test event</h2>
      <p className="mt-1 text-sm text-muted">The text is signed and sent exactly as written.</p>
      <Field label="JSON event" htmlFor="test-event">
        <textarea
          id="test-event"
          className={`${fieldClass} min-h-40 font-mono text-xs leading-relaxed`}
          value={raw}
          spellCheck={false}
          onChange={(event) => setRaw(event.target.value)}
        />
      </Field>
      <div className="mt-3">
        <Button variant="primary" onClick={() => void send()} disabled={sending}>
          {sending ? "Sending…" : "Send"}
        </Button>
      </div>
      {error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {accepted ? (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          Accepted. This run is {accepted.status}.{" "}
          <Link href={`/runs/${accepted.runId}`} className="font-medium text-brand underline">
            Open run
          </Link>
        </p>
      ) : null}
    </section>
  );
}
