"use client";

import { useEffect, useState } from "react";
import { buildWebhookCurl, sampleEventBody, webhookUrl } from "../lib/curl";
import { signRawBody } from "../lib/sign";

export function CurlExample({ flowId, secret }: { flowId: string; secret: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [curl, setCurl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = webhookUrl(flowId, window.location.hostname || "localhost");
    setUrl(nextUrl);
    let cancelled = false;
    void signRawBody(secret, sampleEventBody)
      .then((signature) => {
        if (!cancelled) {
          setCurl(buildWebhookCurl(nextUrl, sampleEventBody, signature));
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not build the curl example");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [flowId, secret]);

  async function copy() {
    if (!curl) {
      return;
    }
    try {
      await navigator.clipboard.writeText(curl);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Could not copy. Select the example and copy it manually.");
    }
  }

  return (
    <section>
      <h2>Webhook</h2>
      <p className="label">Webhook URL</p>
      <p>{url ?? "Preparing the webhook URL…"}</p>
      <label htmlFor="curl-example">curl example</label>
      <textarea id="curl-example" readOnly value={curl ?? "Preparing the signed example…"} />
      <div className="actions">
        <button type="button" onClick={() => void copy()} disabled={!curl}>
          Copy curl
        </button>
      </div>
      {copied ? <p className="success" role="status">Copied.</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}
