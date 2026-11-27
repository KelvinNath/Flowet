"use client";

import Link from "next/link";
import { FlowForm } from "../../../components/flow-form";

export default function NewFlowPage() {
  return (
    <main>
      <h1>New flow</h1>
      <p>
        <Link href="/flows">Back to flows</Link>
      </p>
      <FlowForm mode="create" />
    </main>
  );
}
