"use client";

import { useEffect, useState } from "react";
import { buildWebhookCurl, sampleEventBody, webhookUrl } from "../lib/curl";
import { signRawBody } from "../lib/sign";
import { Button } from "./ui/button";
import { fieldClass } from "./ui/field";
import { Icon } from "./ui/icons";

export function CurlExample({ flowId, secret }: { flowId: string; secret: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [curl, setCurl] = useState<string | null>(null);
  const [copied, setCopied] = useState<"url" | "curl" | null>(null);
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

  async function copy(value: string, kind: "url" | "curl") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setError(null);
    } catch {
      setCopied(null);
      setError("Could not copy. Select the example and copy it manually.");
    }
  }

  return (
    <section className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-ink">Webhook URL</h2>
      <p className="mt-3 break-all font-mono text-sm text-ink">{url ?? "Preparing the webhook URL…"}</p>
      <Button className="mt-3" onClick={() => url && void copy(url, "url")} disabled={!url}>
        <Icon name="copy" />
        Copy URL
      </Button>
      <label htmlFor="curl-example" className="mb-1.5 mt-4 block text-sm font-medium text-ink">
        curl example
      </label>
      <textarea
        id="curl-example"
        className={`${fieldClass} min-h-36 font-mono text-xs leading-relaxed`}
        readOnly
        value={curl ?? "Preparing the signed example…"}
      />
      <Button className="mt-3" onClick={() => curl && void copy(curl, "curl")} disabled={!curl}>
        <Icon name="copy" />
        Copy curl
      </Button>
      {copied ? (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          {copied === "url" ? "URL copied." : "Copied."}
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
