"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { flowDetailSchema, type FlowDetail } from "@flowlet/shared";
import { FlowForm } from "../../../../components/flow-form";
import { buttonClass } from "../../../../components/ui/button";
import { Breadcrumb, PageHeader } from "../../../../components/ui/page-header";
import { ErrorState, LoadingState } from "../../../../components/ui/states";
import { ApiRequestError, requestParsed } from "../../../../lib/api";

export default function EditFlowPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [flow, setFlow] = useState<FlowDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaded = flow?.id === id ? flow : null;

  function load() {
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
    return controller;
  }

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [id]);

  return (
    <main>
      <Breadcrumb
        items={[
          { href: "/flows", label: "Flows" },
          { href: id ? `/flows/${id}` : "/flows", label: loaded?.name ?? "Flow" },
          { label: "Edit" },
        ]}
      />
      <PageHeader
        title="Edit flow"
        description="Update the name, description, and steps. The save bar stays at the bottom of the screen."
        actions={
          <Link className={buttonClass("secondary")} href={id ? `/flows/${id}` : "/flows"}>
            Cancel
          </Link>
        }
      />
      {loading || (!loaded && !error) ? <LoadingState label="Loading flow…" /> : null}
      {error ? <ErrorState message={error} onRetry={() => load()} /> : null}
      {loaded ? <FlowForm key={loaded.id} mode="edit" initial={loaded} /> : null}
    </main>
  );
}
