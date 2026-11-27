"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { flowDetailSchema, type FlowDetail } from "@flowlet/shared";
import { FlowForm } from "../../../../components/flow-form";
import { ErrorMessage, Loading } from "../../../../components/messages";
import { ApiRequestError, requestParsed } from "../../../../lib/api";

export default function EditFlowPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [flow, setFlow] = useState<FlowDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaded = flow?.id === id ? flow : null;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void requestParsed(`/api/flows/${id}`, flowDetailSchema, { signal: controller.signal })
      .then((nextFlow) => {
        setFlow(nextFlow);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught instanceof ApiRequestError ? caught.message : "Could not load the flow");
        setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  return (
    <main>
      <h1>Edit flow</h1>
      <p>
        <Link href={id ? `/flows/${id}` : "/flows"}>Back to flow</Link>
      </p>
      {loading || (!loaded && !error) ? <Loading label="Loading flow…" /> : null}
      {error ? <ErrorMessage message={error} /> : null}
      {loaded ? <FlowForm key={loaded.id} mode="edit" initial={loaded} /> : null}
    </main>
  );
}
