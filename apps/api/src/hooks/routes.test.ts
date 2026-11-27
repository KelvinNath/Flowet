import { afterAll, expect, test } from "bun:test";
import { ObjectId } from "mongodb";
import { Pool } from "pg";
import {
  apiErrorSchema,
  flowDetailSchema,
  webhookAcceptedResponseSchema,
  type FlowDetail,
} from "@flowlet/shared";
import { createApp } from "../app";
import { ensureFlows } from "../db/flows";
import { createRunRepository, type RunRepository, type StoredRun } from "../db/runs";
import type { FetchLike } from "../engine/http";
import { signBody } from "./signature";

const mongoUrl = process.env.MONGODB_URL;
const databaseUrl = process.env.DATABASE_URL;
const flowIds: string[] = [];

const orderSteps = [
  { type: "filter", field: "order.amount", operator: "gt", value: 1000 },
  {
    type: "transform",
    mapping: {
      orderId: "order.id",
      total: "order.amount",
      email: "order.customer.email",
    },
  },
  {
    type: "http_request",
    url: "http://localhost:4000/api/mock/receiver",
    method: "POST",
  },
];

const orderEvent = {
  event: "order.created",
  order: {
    id: "ORD-1042",
    amount: 4999,
    currency: "INR",
    customer: { name: "Asha Rao", email: "asha@example.com" },
  },
};

let app: ReturnType<typeof createApp> | undefined;
let runs: RunRepository | undefined;
let closeResources: (() => Promise<void>) | undefined;

if (mongoUrl && databaseUrl) {
  const mongo = await ensureFlows(mongoUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  runs = createRunRepository(pool);
  const fetchImpl: FetchLike = async (url, init) => {
    const parsed = new URL(url);
    return app!.request(`${parsed.pathname}${parsed.search}`, {
      method: init?.method,
      headers: init?.headers,
      body: init?.body,
    });
  };
  app = createApp(mongo.flows, runs, { fetch: fetchImpl });
  closeResources = async () => {
    for (const id of flowIds) {
      await runs?.deleteByFlowId(id);
      await app?.request(`/api/flows/${id}`, { method: "DELETE" });
    }
    await pool.end();
    await mongo.client.close();
  };
}

afterAll(async () => {
  await closeResources?.();
});

test.skipIf(!app)("accepts a signature over the raw body, not a re-serialized body", async () => {
  const flow = await createFlow([
    { type: "filter", field: "order.amount", operator: "gt", value: 1000 },
  ]);
  const raw = '{"order":{"amount":  4999}}';
  const compact = JSON.stringify(JSON.parse(raw));
  expect(compact).not.toBe(raw);

  const accepted = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  expect(accepted.status).toBe(200);
  expect(webhookAcceptedResponseSchema.parse(await accepted.json()).status).toBe("success");

  const rejected = await hook(flow.id, raw, sign(flow.webhookSecret, compact));
  expect(rejected.status).toBe(401);
  expect(apiErrorSchema.parse(await rejected.json()).error.code).toBe("UNAUTHORIZED");
  expect(await runs?.countByFlowId(flow.id)).toBe(1);
});

test.skipIf(!app)("returns 401 for a missing, incorrect, or malformed signature and stores nothing", async () => {
  const flow = await createFlow(orderSteps);
  const raw = "{}";

  const missing = await hook(flow.id, raw, null);
  const incorrect = await hook(flow.id, raw, sign("wrong-secret", raw));
  const malformed = await hook(flow.id, raw, "sha256=not-a-digest");
  const wrongPrefix = await hook(flow.id, raw, `md5=${"ab".repeat(32)}`);

  for (const response of [missing, incorrect, malformed, wrongPrefix]) {
    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe("UNAUTHORIZED");
  }
  expect(await runs?.countByFlowId(flow.id)).toBe(0);
});

test.skipIf(!app)("returns 400 for invalid JSON after a valid signature and stores nothing", async () => {
  const flow = await createFlow(orderSteps);
  const raw = "{";
  const response = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  expect(response.status).toBe(400);
  expect(apiErrorSchema.parse(await response.json()).error.code).toBe("VALIDATION_ERROR");
  expect(await runs?.countByFlowId(flow.id)).toBe(0);
});

test.skipIf(!app)("returns 404 for an unknown flow and stores nothing", async () => {
  const missingId = new ObjectId().toHexString();
  const response = await hook(missingId, "{}", sign("unused", "{}"));
  expect(response.status).toBe(404);
  expect(apiErrorSchema.parse(await response.json()).error.code).toBe("NOT_FOUND");
  expect(await runs?.countByFlowId(missingId)).toBe(0);

  const invalid = await app!.request("/api/hooks/not-a-flow", {
    method: "POST",
    body: "{}",
  });
  expect(invalid.status).toBe(404);
});

test.skipIf(!app)("checks the signature and JSON before the disabled flag", async () => {
  const flow = await createFlow(orderSteps, false);
  const raw = "{}";

  const unsigned = await hook(flow.id, raw, null);
  expect(unsigned.status).toBe(401);

  const invalidJson = await hook(flow.id, "{", sign(flow.webhookSecret, "{"));
  expect(invalidJson.status).toBe(400);

  const disabled = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  expect(disabled.status).toBe(409);
  expect(apiErrorSchema.parse(await disabled.json()).error.code).toBe("CONFLICT");
  expect(await runs?.countByFlowId(flow.id)).toBe(0);
});

test.skipIf(!app)("executes an accepted event and persists the run and steps", async () => {
  const flow = await createFlow(orderSteps);
  const raw = JSON.stringify(orderEvent);
  const response = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  expect(response.status).toBe(200);
  const accepted = webhookAcceptedResponseSchema.parse(await response.json());
  expect(accepted.status).toBe("success");

  const stored = await requireRun(accepted.runId);
  expect(stored.flowId).toBe(flow.id);
  expect(stored.status).toBe("success");
  expect(stored.payload).toEqual(orderEvent);
  expect(stored.error).toBeNull();
  expect(stored.durationMs).toBeGreaterThanOrEqual(0);
  expect(stored.finishedAt.getTime() - stored.startedAt.getTime()).toBe(stored.durationMs);
  expect(stored.steps.map((step) => step.status)).toEqual(["success", "success", "success"]);
  expect(stored.steps.map((step) => step.type)).toEqual(["filter", "transform", "http_request"]);
  expect(stored.steps[2]?.input).toEqual({
    orderId: "ORD-1042",
    total: 4999,
    email: "asha@example.com",
  });
  expect(stored.steps[2]?.output).toMatchObject({ statusCode: 200, truncated: false });
});

test.skipIf(!app)("persists a filtered run and its skipped steps", async () => {
  const flow = await createFlow(orderSteps);
  const event = { ...orderEvent, order: { ...orderEvent.order, amount: 500 } };
  const raw = JSON.stringify(event);
  const response = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  const accepted = webhookAcceptedResponseSchema.parse(await response.json());
  expect(accepted.status).toBe("filtered");

  const stored = await requireRun(accepted.runId);
  expect(stored.status).toBe("filtered");
  expect(stored.error).toBeNull();
  expect(stored.payload).toEqual(event);
  expect(stored.steps.map((step) => step.status)).toEqual(["success", "skipped", "skipped"]);
  expect(stored.steps[1]).toMatchObject({
    input: null,
    output: null,
    error: null,
    durationMs: 0,
  });
});

test.skipIf(!app)("persists a failed HTTP step and skips the steps after it", async () => {
  const flow = await createFlow([
    { type: "filter", field: "order.amount", operator: "gt", value: 1000 },
    {
      type: "http_request",
      url: "http://localhost:4000/api/mock/receiver?fail=1",
      method: "POST",
    },
    { type: "transform", mapping: { orderId: "order.id" } },
  ]);
  const raw = JSON.stringify(orderEvent);
  const response = await hook(flow.id, raw, sign(flow.webhookSecret, raw));
  const accepted = webhookAcceptedResponseSchema.parse(await response.json());
  expect(accepted.status).toBe("failed");

  const stored = await requireRun(accepted.runId);
  expect(stored.status).toBe("failed");
  expect(stored.error).toBe("HTTP request returned status 500");
  expect(stored.steps.map((step) => step.status)).toEqual(["success", "failed", "skipped"]);
  expect(stored.steps[1]?.output).toMatchObject({ statusCode: 500 });
  expect(stored.steps[2]).toMatchObject({ status: "skipped", input: null, output: null });
});

async function createFlow(steps: unknown[], enabled = true): Promise<FlowDetail> {
  const response = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Webhook flow",
      enabled,
      steps,
    }),
  });
  expect(response.status).toBe(200);
  const flow = flowDetailSchema.parse(await response.json());
  flowIds.push(flow.id);
  return flow;
}

function sign(secret: string, raw: string): string {
  return signBody(secret, new TextEncoder().encode(raw));
}

async function hook(flowId: string, raw: string, signature: string | null): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature !== null) {
    headers["x-flowlet-signature"] = signature;
  }
  return app!.request(`/api/hooks/${flowId}`, {
    method: "POST",
    headers,
    body: raw,
  });
}

async function requireRun(id: string): Promise<StoredRun> {
  const stored = await runs?.findById(id);
  if (!stored) {
    throw new Error(`Run ${id} was not stored`);
  }
  return stored;
}
