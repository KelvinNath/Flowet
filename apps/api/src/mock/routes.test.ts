import { expect, test } from "bun:test";
import { apiErrorSchema } from "@flowlet/shared";
import { createApp } from "../app";
import type { FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";

const flows: FlowRepository = {
  ensureIndexes: async () => {},
  insert: async () => {
    throw new Error("unused");
  },
  findById: async () => null,
  list: async () => [],
  update: async () => false,
  delete: async () => false,
  listIndexes: async () => [],
};

const runs: RunRepository = {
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

test("POST /api/mock/receiver echoes JSON and fail=1 returns 500", async () => {
  const app = createApp(flows, runs);
  const payload = { orderId: "ORD-1042", total: 4999 };

  const echoed = await app.request("/api/mock/receiver", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  expect(echoed.status).toBe(200);
  expect(await echoed.json()).toEqual(payload);

  const failed = await app.request("/api/mock/receiver?fail=1", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  expect(failed.status).toBe(500);
  expect(apiErrorSchema.parse(await failed.json()).error.code).toBe("MOCK_FAILED");

  const invalid = await app.request("/api/mock/receiver", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  expect(invalid.status).toBe(400);
  expect(apiErrorSchema.parse(await invalid.json()).error.code).toBe("VALIDATION_ERROR");
});
