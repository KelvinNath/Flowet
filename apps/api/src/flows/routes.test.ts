import { afterAll, expect, test } from "bun:test";
import { ObjectId } from "mongodb";
import {
  apiErrorSchema,
  flowDetailSchema,
  flowListResponseSchema,
} from "@flowlet/shared";
import { createApp } from "../app";
import { ensureFlows } from "../db/flows";
import type { RunRepository } from "../db/runs";

const mongoUrl = process.env.MONGODB_URL;
const exampleSteps = [
  {
    type: "filter",
    field: "order.amount",
    operator: "gt",
    value: 1000,
  },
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

const createdIds: string[] = [];
const unusedRuns: RunRepository = {
  insert: async () => {
    throw new Error("unused");
  },
  findById: async () => null,
  countByFlowId: async () => 0,
  deleteByFlowId: async () => {},
  listByFlow: async () => {
    throw new Error("unused");
  },
  stats: async () => {
    throw new Error("unused");
  },
  latestStatusByFlowIds: async () => new Map(),
};
let app: ReturnType<typeof createApp> | undefined;
let closeMongo: (() => Promise<void>) | undefined;

if (mongoUrl) {
  const mongo = await ensureFlows(mongoUrl);
  app = createApp(mongo.flows, unusedRuns);
  closeMongo = async () => {
    await mongo.client.close();
  };
}

afterAll(async () => {
  if (!app) {
    return;
  }
  for (const id of createdIds) {
    await app.request(`/api/flows/${id}`, { method: "DELETE" });
  }
  await closeMongo?.();
});

test.skipIf(!app)("creates a flow and returns the server-generated secret", async () => {
  const response = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "High value orders",
      enabled: true,
      steps: exampleSteps,
    }),
  });

  expect(response.status).toBe(200);
  const body: unknown = await response.json();
  const parsed = flowDetailSchema.parse(body);
  createdIds.push(parsed.id);
  expect(parsed.description).toBeNull();
  expect(parsed.enabled).toBe(true);
  expect(parsed.steps).toHaveLength(3);
  expect(parsed.webhookSecret.length).toBeGreaterThan(0);
  expect(JSON.stringify(body)).not.toContain("stepsConfiguration");
});

test.skipIf(!app)("rejects a short name with the validation envelope", async () => {
  const response = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "No",
      enabled: true,
      steps: exampleSteps,
    }),
  });

  expect(response.status).toBe(400);
  const body: unknown = await response.json();
  const parsed = apiErrorSchema.parse(body);
  expect(parsed.error.code).toBe("VALIDATION_ERROR");
  expect(parsed.error.message).toBe("Name must be at least 3 characters");
});

test.skipIf(!app)("rejects too few and too many steps", async () => {
  const none = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "No steps",
      enabled: true,
      steps: [],
    }),
  });
  expect(none.status).toBe(400);
  expect(apiErrorSchema.parse(await none.json()).error.code).toBe(
    "VALIDATION_ERROR",
  );

  const tooMany = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Too many steps",
      enabled: true,
      steps: Array.from({ length: 6 }, () => exampleSteps[0]),
    }),
  });
  expect(tooMany.status).toBe(400);
  expect(apiErrorSchema.parse(await tooMany.json()).error.code).toBe(
    "VALIDATION_ERROR",
  );
});

test.skipIf(!app)("returns 404 for a missing or invalid flow id", async () => {
  const missing = await app!.request(`/api/flows/${new ObjectId().toHexString()}`);
  expect(missing.status).toBe(404);
  expect(apiErrorSchema.parse(await missing.json()).error.code).toBe("NOT_FOUND");

  const invalid = await app!.request("/api/flows/not-a-flow");
  expect(invalid.status).toBe(404);
  expect(apiErrorSchema.parse(await invalid.json()).error.code).toBe("NOT_FOUND");
});

test.skipIf(!app)(
  "lists flows without the secret or steps and returns both from detail",
  async () => {
    const created = await app!.request("/api/flows", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Listed flow",
        description: "Visible summary",
        enabled: true,
        steps: exampleSteps,
      }),
    });
    const detail = flowDetailSchema.parse(await created.json());
    createdIds.push(detail.id);

    const listResponse = await app!.request("/api/flows");
    expect(listResponse.status).toBe(200);
    const list = flowListResponseSchema.parse(await listResponse.json());
    const item = list.flows.find((flow) => flow.id === detail.id);
    expect(item).toBeDefined();
    expect(item?.latestRunStatus).toBeNull();
    expect(item).not.toHaveProperty("webhookSecret");
    expect(item).not.toHaveProperty("steps");
    expect(JSON.stringify(list)).not.toContain(detail.webhookSecret);

    const fetched = await app!.request(`/api/flows/${detail.id}`);
    expect(fetched.status).toBe(200);
    const again = flowDetailSchema.parse(await fetched.json());
    expect(again.webhookSecret).toBe(detail.webhookSecret);
    expect(JSON.stringify(again.steps)).toBe(JSON.stringify(exampleSteps));
  },
);

test.skipIf(!app)("updates fields through PATCH, including enabled", async () => {
  const created = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Patch me",
      enabled: true,
      steps: exampleSteps,
    }),
  });
  const detail = flowDetailSchema.parse(await created.json());
  createdIds.push(detail.id);

  const patched = await app!.request(`/api/flows/${detail.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Patched flow", enabled: false }),
  });
  expect(patched.status).toBe(200);
  const updated = flowDetailSchema.parse(await patched.json());
  expect(updated.name).toBe("Patched flow");
  expect(updated.enabled).toBe(false);
  expect(updated.webhookSecret).toBe(detail.webhookSecret);
});

test.skipIf(!app)("deletes a flow", async () => {
  const created = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Delete me",
      enabled: true,
      steps: exampleSteps,
    }),
  });
  const detail = flowDetailSchema.parse(await created.json());

  const deleted = await app!.request(`/api/flows/${detail.id}`, {
    method: "DELETE",
  });
  expect(deleted.status).toBe(204);
  expect(await deleted.text()).toBe("");

  const fetched = await app!.request(`/api/flows/${detail.id}`);
  expect(fetched.status).toBe(404);
});
