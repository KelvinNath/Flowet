import { expect, test } from "bun:test";
import { apiPort } from "@flowlet/shared";
import { buildWebhookCurl, sampleEventBody, webhookUrl } from "./curl";

test("the curl example signs the exact sample body for port 4000", () => {
  const url = webhookUrl("flow-1", "localhost");
  const curl = buildWebhookCurl(url, sampleEventBody, "sha256=abc");
  expect(url).toBe(`http://localhost:${apiPort}/api/hooks/flow-1`);
  expect(curl).toContain(`http://localhost:${apiPort}/api/hooks/flow-1`);
  expect(curl).toContain("X-Flowlet-Signature: sha256=abc");
  expect(curl).toContain(`-d '${sampleEventBody}'`);
  expect(JSON.parse(sampleEventBody)).toMatchObject({ event: "order.created" });
});

test("curl quoting keeps a single quote inside the raw body", () => {
  const curl = buildWebhookCurl("http://localhost:4000/api/hooks/flow-1", `{"name":"a's"}`, "sha256=abc");
  expect(curl).toContain(`-d '{"name":"a'\\''s"}'`);
});
