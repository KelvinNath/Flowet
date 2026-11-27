"use client";

import { useState } from "react";
import { webhookAcceptedResponseSchema } from "@flowlet/shared";
import { ApiRequestError, requestParsed } from "../lib/api";
import { sampleEventBody } from "../lib/curl";
import { signRawBody } from "../lib/sign";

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
  const [result, setResult] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    setError(null);
    setResult(null);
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
      setResult(`Accepted. Run ${accepted.runId} is ${accepted.status}.`);
      onSent();
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : "Could not send the event");
    } finally {
      setSending(false);
    }
  }

  return (
    <section>
      <h2>Send test event</h2>
      <label htmlFor="test-event">JSON event</label>
      <textarea
        id="test-event"
        value={raw}
        spellCheck={false}
        onChange={(event) => setRaw(event.target.value)}
      />
      <div className="actions">
        <button type="button" onClick={() => void send()} disabled={sending}>
          {sending ? "Sending…" : "Send"}
        </button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {result ? <p className="success" role="status">{result}</p> : null}
    </section>
  );
}
