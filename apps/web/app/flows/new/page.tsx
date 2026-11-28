"use client";

import Link from "next/link";
import { FlowForm } from "../../../components/flow-form";
import { buttonClass } from "../../../components/ui/button";
import { Breadcrumb, PageHeader } from "../../../components/ui/page-header";

export default function NewFlowPage() {
  return (
    <main>
      <Breadcrumb items={[{ href: "/flows", label: "Flows" }, { label: "New flow" }]} />
      <PageHeader
        title="New flow"
        description="Name the flow and arrange up to five steps. The save bar stays at the bottom of the screen."
        actions={
          <Link className={buttonClass("secondary")} href="/flows">
            Cancel
          </Link>
        }
      />
      <FlowForm mode="create" />
    </main>
  );
}
