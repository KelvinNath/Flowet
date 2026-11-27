import { randomUUID } from "node:crypto";
import { afterAll, expect, test } from "bun:test";
import { Pool } from "pg";
import {
  apiErrorSchema,
  flowDetailSchema,
  flowListResponseSchema,
  flowStatsSchema,
  runListResponseSchema,
  runSchema,
  type FlowDetail,
  type RunStatus,
} from "@flowlet/shared";
import { createApp } from "../app";
import { ensureFlows } from "../db/flows";
import { createRunRepository, type RunRepository } from "../db/runs";

const mongoUrl = process.env.MONGODB_URL;
const databaseUrl = process.env.DATABASE_URL;
const flowIds: string[] = [];

let app: ReturnType<typeof createApp> | undefined;
let runs: RunRepository | undefined;
let closeResources: (() => Promise<void>) | undefined;

if (mongoUrl && databaseUrl) {
  const mongo = await ensureFlows(mongoUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  runs = createRunRepository(pool);
  app = createApp(mongo.flows, runs);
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

test.skipIf(!app)(
  "lists runs newest first, pages without gaps, and enforces the limit",
  async () => {
    const flow = await createFlow();
    const seeds = Array.from({ length: 25 }, (_, index) => ({
      id: randomUUID(),
      index,
      status: statusFor(index),
      startedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
      durationMs: 100 + index,
    }));

    for (const seed of seeds) {
      await insertRun(flow.id, seed);
    }

    const newestFirst = [...seeds].sort(
      (left, right) => right.startedAt.getTime() - left.startedAt.getTime(),
    );

    const first = await listRuns(flow.id);
    const firstPage = runListResponseSchema.parse(await first.json());
    expect(first.status).toBe(200);
    expect(firstPage.items.map((item) => item.id)).toEqual(
      newestFirst.slice(0, 20).map((seed) => seed.id),
    );
    expect(firstPage.items[0]?.startedAt).toBe(newestFirst[0]?.startedAt.toISOString());
    expect(firstPage.items[0]).not.toHaveProperty("payload");
    expect(firstPage.items[0]).not.toHaveProperty("steps");
    expect(firstPage.nextCursor).not.toBeNull();

    const second = await listRuns(flow.id, { cursor: firstPage.nextCursor ?? "" });
    const secondPage = runListResponseSchema.parse(await second.json());
    expect(secondPage.items.map((item) => item.id)).toEqual(
      newestFirst.slice(20).map((seed) => seed.id),
    );
    expect(secondPage.nextCursor).toBeNull();

    const seen = [...firstPage.items, ...secondPage.items].map((item) => item.id);
    expect(new Set(seen).size).toBe(newestFirst.length);
    expect(seen).toEqual(newestFirst.map((seed) => seed.id));

    const capped = await listRuns(flow.id, { limit: "100" });
    const all = runListResponseSchema.parse(await capped.json());
    expect(all.items).toHaveLength(25);
    expect(all.nextCursor).toBeNull();

    const tooHigh = await listRuns(flow.id, { limit: "101" });
    expect(tooHigh.status).toBe(400);
    expect(apiErrorSchema.parse(await tooHigh.json()).error.message).toBe(
      "Limit must be at most 100",
    );

    const successes = newestFirst.filter((seed) => seed.status === "success");
    const filtered = await listRuns(flow.id, { status: "success", limit: "2" });
    const successPage = runListResponseSchema.parse(await filtered.json());
    expect(successPage.items.map((item) => item.id)).toEqual(
      successes.slice(0, 2).map((seed) => seed.id),
    );
    const rest = await listRuns(flow.id, {
      status: "success",
      limit: "20",
      cursor: successPage.nextCursor ?? "",
    });
    const successRest = runListResponseSchema.parse(await rest.json());
    expect(
      [...successPage.items, ...successRest.items].map((item) => item.id),
    ).toEqual(successes.map((seed) => seed.id));
  },
);

test.skipIf(!app)("a shared timestamp does not skip or repeat rows", async () => {
  const flow = await createFlow();
  const same = new Date(Date.UTC(2026, 0, 2, 0, 0, 0));
  const rows = [
    { id: "id-new", startedAt: new Date(Date.UTC(2026, 0, 2, 0, 0, 2)) },
    { id: "id-b", startedAt: same },
    { id: "id-a", startedAt: same },
    { id: "id-old", startedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 0)) },
  ];
  for (const row of rows) {
    await insertRun(flow.id, {
      ...row,
      index: 0,
      status: "success",
      durationMs: 10,
    });
  }

  const first = runListResponseSchema.parse(await (await listRuns(flow.id, { limit: "2" })).json());
  const second = runListResponseSchema.parse(
    await (await listRuns(flow.id, { limit: "2", cursor: first.nextCursor ?? "" })).json(),
  );
  expect([...first.items, ...second.items].map((item) => item.id)).toEqual([
    "id-new",
    "id-b",
    "id-a",
    "id-old",
  ]);
  expect(second.nextCursor).toBeNull();
});

test.skipIf(!app)("returns an empty history and zero statistics for a flow with no runs", async () => {
  const flow = await createFlow();
  const history = runListResponseSchema.parse(await (await listRuns(flow.id)).json());
  expect(history).toEqual({ items: [], nextCursor: null });

  const stats = flowStatsSchema.parse(await (await app!.request(`/api/flows/${flow.id}/stats`)).json());
  expect(stats).toEqual({
    total: 0,
    success: 0,
    failed: 0,
    filtered: 0,
    avgDurationMs: null,
    lastRunAt: null,
  });
});

test.skipIf(!app)("returns one run with its steps and 404 for an unknown run", async () => {
  const flow = await createFlow();
  const startedAt = new Date(Date.UTC(2026, 2, 1, 0, 0, 0));
  const id = randomUUID();
  await insertRun(flow.id, {
    id,
    index: 7,
    status: "failed",
    startedAt,
    durationMs: 40,
    steps: [
      {
        position: 0,
        type: "filter",
        status: "success",
        input: { order: { amount: 7 } },
        output: { matched: true },
        error: null,
        durationMs: 5,
      },
      {
        position: 1,
        type: "http_request",
        status: "failed",
        input: { order: { amount: 7 } },
        output: { statusCode: 500, body: "nope", truncated: false },
        error: "HTTP request returned status 500",
        durationMs: 35,
      },
    ],
  });

  const response = await app!.request(`/api/runs/${id}`);
  expect(response.status).toBe(200);
  const run = runSchema.parse(await response.json());
  expect(run).toMatchObject({
    id,
    flowId: flow.id,
    status: "failed",
    payload: { index: 7 },
    durationMs: 40,
    error: "step failed",
  });
  expect(run.steps.map((step) => step.position)).toEqual([0, 1]);
  expect(run.steps[1]).toMatchObject({
    status: "failed",
    error: "HTTP request returned status 500",
    durationMs: 35,
    output: { statusCode: 500, body: "nope", truncated: false },
  });

  const missing = await app!.request(`/api/runs/${randomUUID()}`);
  expect(missing.status).toBe(404);
  expect(apiErrorSchema.parse(await missing.json()).error.code).toBe("NOT_FOUND");
});

test.skipIf(!app)("calculates statistics in SQL for the stored rows", async () => {
  const flow = await createFlow();
  const seeds = [0, 1, 2, 3].map((index) => ({
    id: randomUUID(),
    index,
    status: statusFor(index),
    startedAt: new Date(Date.UTC(2026, 3, 1, 0, index, 0)),
    durationMs: 100 + index,
  }));
  for (const seed of seeds) {
    await insertRun(flow.id, seed);
  }

  const response = await app!.request(`/api/flows/${flow.id}/stats`);
  expect(response.status).toBe(200);
  expect(flowStatsSchema.parse(await response.json())).toEqual({
    total: 4,
    success: 2,
    failed: 1,
    filtered: 1,
    avgDurationMs: 101.5,
    lastRunAt: seeds[3]?.startedAt.toISOString(),
  });
});

test.skipIf(!app)("flow listing returns each flow's latest run status", async () => {
  const quiet = await createFlow();
  const finished = await createFlow();
  const failed = await createFlow();
  await insertRun(finished.id, {
    id: randomUUID(),
    index: 1,
    status: "failed",
    startedAt: new Date(Date.UTC(2026, 4, 1, 0, 0, 0)),
    durationMs: 10,
  });
  await insertRun(finished.id, {
    id: randomUUID(),
    index: 2,
    status: "success",
    startedAt: new Date(Date.UTC(2026, 4, 2, 0, 0, 0)),
    durationMs: 10,
  });
  await insertRun(failed.id, {
    id: randomUUID(),
    index: 3,
    status: "filtered",
    startedAt: new Date(Date.UTC(2026, 4, 3, 0, 0, 0)),
    durationMs: 10,
  });

  const response = await app!.request("/api/flows");
  expect(response.status).toBe(200);
  const list = flowListResponseSchema.parse(await response.json());
  const byId = new Map(list.flows.map((flow) => [flow.id, flow]));
  expect(byId.get(quiet.id)?.latestRunStatus).toBeNull();
  expect(byId.get(finished.id)?.latestRunStatus).toBe("success");
  expect(byId.get(failed.id)?.latestRunStatus).toBe("filtered");
  expect(byId.get(finished.id)).not.toHaveProperty("webhookSecret");
  expect(byId.get(finished.id)).not.toHaveProperty("steps");
  expect(JSON.stringify(list)).not.toContain(finished.webhookSecret);
});

test.skipIf(!app)("rejects an unknown flow, a bad status, and a bad cursor", async () => {
  const unknown = await listRuns(randomUUID());
  expect(unknown.status).toBe(404);

  const flow = await createFlow();
  const badStatus = await listRuns(flow.id, { status: "skipped" });
  expect(badStatus.status).toBe(400);
  const badCursor = await listRuns(flow.id, { cursor: "not-a-cursor" });
  expect(badCursor.status).toBe(400);
  const missingStats = await app!.request(`/api/flows/${randomUUID()}/stats`);
  expect(missingStats.status).toBe(404);
});

function statusFor(index: number): RunStatus {
  if (index % 3 === 0) {
    return "success";
  }
  if (index % 3 === 1) {
    return "failed";
  }
  return "filtered";
}

async function createFlow(): Promise<FlowDetail> {
  const response = await app!.request("/api/flows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "History flow",
      enabled: true,
      steps: [{ type: "filter", field: "index", operator: "gt", value: 0 }],
    }),
  });
  expect(response.status).toBe(200);
  const flow = flowDetailSchema.parse(await response.json());
  flowIds.push(flow.id);
  return flow;
}

async function insertRun(
  flowId: string,
  seed: {
    id: string;
    index: number;
    status: RunStatus;
    startedAt: Date;
    durationMs: number;
    steps?: {
      position: number;
      type: "filter" | "transform" | "http_request";
      status: "success" | "failed" | "skipped";
      input: unknown;
      output: unknown;
      error: string | null;
      durationMs: number;
    }[];
  },
): Promise<void> {
  const steps = seed.steps ?? [
    {
      position: 0,
      type: "filter" as const,
      status: "success" as const,
      input: { index: seed.index },
      output: { matched: true },
      error: null,
      durationMs: 1,
    },
  ];
  await runs?.insert({
    id: seed.id,
    flowId,
    status: seed.status,
    payload: { index: seed.index },
    startedAt: seed.startedAt,
    finishedAt: new Date(seed.startedAt.getTime() + seed.durationMs),
    durationMs: seed.durationMs,
    error: seed.status === "failed" ? "step failed" : null,
    steps: steps.map((step) => ({ ...step, id: randomUUID() })),
  });
}

async function listRuns(
  flowId: string,
  params: { status?: string; limit?: string; cursor?: string } = {},
): Promise<Response> {
  const query = new URLSearchParams();
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.limit) {
    query.set("limit", params.limit);
  }
  if (params.cursor) {
    query.set("cursor", params.cursor);
  }
  const text = query.toString();
  const suffix = text.length > 0 ? `?${text}` : "";
  return app!.request(`/api/flows/${flowId}/runs${suffix}`);
}
