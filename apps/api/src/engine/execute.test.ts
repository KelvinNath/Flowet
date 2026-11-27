import { expect, test } from "bun:test";
import { Hono } from "hono";
import type { FilterOperator, Step } from "@flowlet/shared";
import { executeSteps } from "./execute";
import { httpTimeoutMs, responseBodyLimitBytes, type FetchLike } from "./http";
import { mockRoutes } from "../mock/routes";

const orderEvent = {
  event: "order.created",
  order: {
    id: "ORD-1042",
    amount: 4999,
    currency: "INR",
    customer: { name: "Asha Rao", email: "asha@example.com" },
  },
};

const mappedOrder = {
  orderId: "ORD-1042",
  total: 4999,
  email: "asha@example.com",
};

const orderSteps: Step[] = [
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

test("each filter operator matches or rejects without coercing types", async () => {
  const cases: {
    operator: FilterOperator;
    actual: unknown;
    expected: unknown;
    status: "success" | "filtered";
  }[] = [
    { operator: "eq", actual: 5, expected: 5, status: "success" },
    { operator: "eq", actual: 5, expected: "5", status: "filtered" },
    { operator: "eq", actual: { a: 1 }, expected: { a: 1 }, status: "success" },
    { operator: "eq", actual: { a: 1 }, expected: { a: "1" }, status: "filtered" },
    { operator: "neq", actual: 5, expected: 6, status: "success" },
    { operator: "neq", actual: 5, expected: 5, status: "filtered" },
    { operator: "gt", actual: 4999, expected: 1000, status: "success" },
    { operator: "gt", actual: 500, expected: 1000, status: "filtered" },
    { operator: "gt", actual: 1000, expected: 1000, status: "filtered" },
    { operator: "lt", actual: 500, expected: 1000, status: "success" },
    { operator: "lt", actual: 1500, expected: 1000, status: "filtered" },
    { operator: "contains", actual: "asha@example.com", expected: "example.com", status: "success" },
    { operator: "contains", actual: "asha@example.com", expected: "missing", status: "filtered" },
  ];

  for (const item of cases) {
    const result = await executeSteps(
      [{ type: "filter", field: "amount", operator: item.operator, value: item.expected }],
      { amount: item.actual },
    );
    expect({ operator: item.operator, status: result.status }).toEqual({
      operator: item.operator,
      status: item.status,
    });
    expect(result.steps[0]?.status).toBe("success");
    expect(result.error).toBeNull();
  }
});

test("dot paths read nested fields and array indexes", async () => {
  const nested = await executeSteps(
    [
      {
        type: "filter",
        field: "order.customer.email",
        operator: "eq",
        value: "asha@example.com",
      },
    ],
    orderEvent,
  );
  expect(nested.status).toBe("success");
  expect(nested.steps[0]?.output).toEqual({
    matched: true,
    found: true,
    value: "asha@example.com",
  });

  const indexed = await executeSteps(
    [{ type: "filter", field: "items.0.sku", operator: "eq", value: "SKU-1" }],
    { items: [{ sku: "SKU-1" }] },
  );
  expect(indexed.status).toBe("success");
});

test("a missing filter path does not match, including eq null and neq", async () => {
  const missing = await executeSteps(
    [{ type: "filter", field: "order.missing", operator: "eq", value: null }],
    orderEvent,
  );
  expect(missing.status).toBe("filtered");
  expect(missing.steps[0]?.output).toEqual({
    matched: false,
    found: false,
    value: null,
  });

  const presentNull = await executeSteps(
    [{ type: "filter", field: "order.note", operator: "eq", value: null }],
    { order: { note: null } },
  );
  expect(presentNull.status).toBe("success");

  const missingNeq = await executeSteps(
    [{ type: "filter", field: "order.missing", operator: "neq", value: 1 }],
    orderEvent,
  );
  expect(missingNeq.status).toBe("filtered");
});

test("gt, lt, and contains fail the step when the types do not match", async () => {
  const compared = await executeSteps(
    [
      { type: "filter", field: "amount", operator: "gt", value: 1000 },
      { type: "transform", mapping: { total: "amount" } },
    ],
    { amount: "4999" },
  );
  expect(compared.status).toBe("failed");
  expect(compared.steps[0]?.status).toBe("failed");
  expect(compared.steps[0]?.error).toBe(
    "Filter comparison gt requires numbers, found string and number",
  );
  expect(compared.steps[1]?.status).toBe("skipped");

  const contained = await executeSteps(
    [{ type: "filter", field: "amount", operator: "contains", value: "49" }],
    { amount: 4999 },
  );
  expect(contained.status).toBe("failed");
  expect(contained.steps[0]?.error).toContain("requires strings");
});

test("transform maps dot paths, turns missing paths into null, and feeds the next step", async () => {
  const result = await executeSteps(
    [
      {
        type: "transform",
        mapping: {
          orderId: "order.id",
          total: "order.amount",
          email: "order.customer.email",
          note: "order.note",
        },
      },
      { type: "filter", field: "orderId", operator: "eq", value: "ORD-1042" },
    ],
    orderEvent,
  );

  expect(result.status).toBe("success");
  expect(result.steps[0]?.output).toEqual({ ...mappedOrder, note: null });
  expect(result.steps[1]?.input).toEqual({ ...mappedOrder, note: null });
});

test("the brief order example succeeds at 4999 and filters at 500", async () => {
  const calls: { method: string; body: string }[] = [];
  const fetch: FetchLike = async (_url, init) => {
    calls.push({
      method: init?.method ?? "",
      body: typeof init?.body === "string" ? init.body : "",
    });
    return new Response("{}", { status: 200 });
  };

  const success = await executeSteps(orderSteps, orderEvent, { fetch });
  expect(success.status).toBe("success");
  expect(success.error).toBeNull();
  expect(success.steps.map((step) => step.status)).toEqual([
    "success",
    "success",
    "success",
  ]);
  expect(success.steps[2]?.input).toEqual(mappedOrder);
  expect(calls).toEqual([{ method: "POST", body: JSON.stringify(mappedOrder) }]);

  calls.length = 0;
  const filtered = await executeSteps(
    orderSteps,
    { ...orderEvent, order: { ...orderEvent.order, amount: 500 } },
    { fetch },
  );
  expect(filtered.status).toBe("filtered");
  expect(filtered.error).toBeNull();
  expect(filtered.steps[0]?.status).toBe("success");
  expect(filtered.steps[0]?.output).toMatchObject({ matched: false, found: true, value: 500 });
  expect(filtered.steps[1]).toMatchObject({
    position: 1,
    type: "transform",
    status: "skipped",
    input: null,
    output: null,
    error: null,
    durationMs: 0,
  });
  expect(filtered.steps[2]?.status).toBe("skipped");
  expect(calls).toHaveLength(0);
});

test("HTTP POST and PUT send the current JSON", async () => {
  const seen: { method: string | undefined; contentType: string | null; body: string }[] = [];
  const fetch: FetchLike = async (_url, init) => {
    seen.push({
      method: init?.method,
      contentType: new Headers(init?.headers).get("content-type"),
      body: typeof init?.body === "string" ? init.body : "",
    });
    return new Response('{"ok":true}', { status: 200 });
  };

  const posted = await executeSteps(
    [
      {
        type: "http_request",
        url: "https://example.com/orders",
        method: "POST",
      },
      { type: "transform", mapping: { id: "order.id" } },
    ],
    orderEvent,
    { fetch },
  );
  expect(posted.status).toBe("success");
  expect(posted.steps[0]?.output).toEqual({
    statusCode: 200,
    body: '{"ok":true}',
    truncated: false,
  });
  expect(posted.steps[1]?.input).toEqual(orderEvent);
  expect(seen[0]).toEqual({
    method: "POST",
    contentType: "application/json",
    body: JSON.stringify(orderEvent),
  });

  const put = await executeSteps(
    [{ type: "http_request", url: "https://example.com/orders/1", method: "PUT" }],
    { updated: true },
    { fetch },
  );
  expect(put.status).toBe("success");
  expect(seen[1]?.method).toBe("PUT");
  expect(seen[1]?.body).toBe(JSON.stringify({ updated: true }));
});

test("a non-2xx response fails the step and skips the rest", async () => {
  const result = await executeSteps(
    [
      { type: "http_request", url: "https://example.com/hook", method: "POST" },
      { type: "transform", mapping: { id: "order.id" } },
    ],
    orderEvent,
    {
      fetch: async () => new Response("rejected", { status: 500 }),
    },
  );

  expect(result.status).toBe("failed");
  expect(result.error).toBe("HTTP request returned status 500");
  expect(result.steps[0]).toMatchObject({
    status: "failed",
    error: "HTTP request returned status 500",
    output: { statusCode: 500, body: "rejected", truncated: false },
  });
  expect(result.steps[1]?.status).toBe("skipped");
});

test("a network error fails the step and the run", async () => {
  const result = await executeSteps(
    [
      { type: "http_request", url: "https://example.com/hook", method: "POST" },
      { type: "filter", field: "order.amount", operator: "gt", value: 1 },
    ],
    orderEvent,
    {
      fetch: () => {
        throw new TypeError("connect ECONNREFUSED");
      },
    },
  );

  expect(result.status).toBe("failed");
  expect(result.steps[0]?.status).toBe("failed");
  expect(result.steps[0]?.error).toBe("HTTP request failed: connect ECONNREFUSED");
  expect(result.steps[0]?.output).toBeNull();
  expect(result.steps[1]?.status).toBe("skipped");
});

test("the HTTP step times out after five seconds", async () => {
  expect(httpTimeoutMs).toBe(5000);
  const started = Date.now();
  const result = await executeSteps(
    [
      { type: "http_request", url: "https://example.com/slow", method: "POST" },
      { type: "transform", mapping: { id: "order.id" } },
    ],
    { ok: true },
    {
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) {
            reject(new Error("missing abort signal"));
            return;
          }
          signal.addEventListener("abort", () => {
            reject(signal.reason);
          });
        }),
    },
  );

  expect(Date.now() - started).toBeGreaterThanOrEqual(4800);
  expect(result.status).toBe("failed");
  expect(result.error).toBe("HTTP request timed out after 5000ms");
  expect(result.steps[0]?.status).toBe("failed");
  expect(result.steps[0]?.output).toBeNull();
  expect(result.steps[0]?.durationMs).toBeGreaterThanOrEqual(4800);
  expect(result.steps[1]?.status).toBe("skipped");
}, 12000);

test("HTTP output keeps the first 2 KB of the response body", async () => {
  const exact = "a".repeat(responseBodyLimitBytes);
  const longer = "b".repeat(responseBodyLimitBytes + 100);
  const fetch: FetchLike = async (url) =>
    new Response(url.endsWith("/exact") ? exact : longer, { status: 200 });

  const withinLimit = await executeSteps(
    [{ type: "http_request", url: "https://example.com/exact", method: "POST" }],
    {},
    { fetch },
  );
  expect(withinLimit.steps[0]?.output).toEqual({
    statusCode: 200,
    body: exact,
    truncated: false,
  });

  const truncated = await executeSteps(
    [{ type: "http_request", url: "https://example.com/long", method: "POST" }],
    {},
    { fetch },
  );
  expect(truncated.steps[0]?.output).toEqual({
    statusCode: 200,
    body: "b".repeat(responseBodyLimitBytes),
    truncated: true,
  });
});

test("an HTTP step uses the mock receiver for success and failure", async () => {
  const app = new Hono();
  app.route("/api/mock", mockRoutes());
  const fetch: FetchLike = async (url, init) => {
    const parsed = new URL(url);
    return app.request(`${parsed.pathname}${parsed.search}`, {
      method: init?.method,
      headers: init?.headers,
      body: init?.body,
    });
  };

  const sent = { orderId: "ORD-1042", total: 4999 };
  const success = await executeSteps(
    [
      {
        type: "http_request",
        url: "http://localhost:4000/api/mock/receiver",
        method: "POST",
      },
    ],
    sent,
    { fetch },
  );
  expect(success.status).toBe("success");
  const output = success.steps[0]?.output;
  expect(output).toMatchObject({ statusCode: 200, truncated: false });
  expect(JSON.parse(responseBody(output))).toEqual(sent);

  const failed = await executeSteps(
    [
      {
        type: "http_request",
        url: "http://localhost:4000/api/mock/receiver?fail=1",
        method: "POST",
      },
    ],
    sent,
    { fetch },
  );
  expect(failed.status).toBe("failed");
  expect(failed.steps[0]?.output).toMatchObject({ statusCode: 500 });
});

function responseBody(output: unknown): string {
  if (
    typeof output === "object" &&
    output !== null &&
    "body" in output &&
    typeof output.body === "string"
  ) {
    return output.body;
  }
  throw new Error("HTTP step output has no body");
}
