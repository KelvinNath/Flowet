import { expect, test } from "bun:test";
import { exampleDraft, validateDraft, type FlowDraft } from "./draft";

test("a named example draft is accepted and keeps numeric filter values", () => {
  const draft = exampleDraft();
  draft.name = "High value orders";
  const result = validateDraft(draft, "create");
  expect(result.ok).toBe(true);
  if (!result.ok) {
    return;
  }
  expect(result.body.steps?.[0]).toMatchObject({
    type: "filter",
    field: "order.amount",
    operator: "gt",
    value: 1000,
  });
});

test("a short name and an empty step list are rejected beside the fields", () => {
  const draft: FlowDraft = { ...exampleDraft(), name: "No", steps: [] };
  const result = validateDraft(draft, "create");
  expect(result.ok).toBe(false);
  if (result.ok) {
    return;
  }
  expect(result.errors.name).toBe("Name must be at least 3 characters");
  expect(result.errors.steps).toBe("Add at least one step");
});

test("more than five steps is rejected", () => {
  const draft = exampleDraft();
  draft.name = "Too many steps";
  draft.steps = Array.from({ length: 6 }, (_, index) => ({
    ...draft.steps[0]!,
    key: `step-${index}`,
  }));
  const result = validateDraft(draft, "create");
  expect(result.ok).toBe(false);
  if (result.ok) {
    return;
  }
  expect(result.errors.steps).toBe("A flow can have at most 5 steps");
});

test("clearing the description on edit stores null", () => {
  const draft = exampleDraft();
  draft.name = "Edited flow";
  draft.description = "";
  const result = validateDraft(draft, "edit");
  expect(result.ok).toBe(true);
  if (!result.ok) {
    return;
  }
  expect(result.body).toMatchObject({ description: null });
});
