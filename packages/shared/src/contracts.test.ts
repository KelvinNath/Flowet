import { expect, test } from "bun:test";
import { apiErrorSchema, createFlowRequestSchema } from "./index";

const createExample = {
  name: "High value orders",
  enabled: true,
  steps: [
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
  ],
};

test("create flow schema accepts the brief example", () => {
  expect(createFlowRequestSchema.safeParse(createExample).success).toBe(true);
});

test("error schema accepts the brief validation envelope", () => {
  const parsed = apiErrorSchema.safeParse({
    error: {
      code: "VALIDATION_ERROR",
      message: "Name must be at least 3 characters",
      details: {},
    },
  });

  expect(parsed.success).toBe(true);
});

test("create flow schema rejects a name shorter than 3 characters", () => {
  const parsed = createFlowRequestSchema.safeParse({
    ...createExample,
    name: "No",
  });

  expect(parsed.success).toBe(false);
});
