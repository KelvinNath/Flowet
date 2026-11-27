import { expect, test } from "bun:test";
import { flowListProjection } from "./flows";

test("flow list projection keeps public fields and drops steps and the secret", () => {
  expect(flowListProjection).toEqual({
    name: 1,
    description: 1,
    enabled: 1,
    createdAt: 1,
  });
  expect(flowListProjection).not.toHaveProperty("steps");
  expect(flowListProjection).not.toHaveProperty("webhookSecret");
});
