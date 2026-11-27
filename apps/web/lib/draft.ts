import {
  createFlowRequestSchema,
  filterOperatorSchema,
  httpMethodSchema,
  stepTypeSchema,
  updateFlowRequestSchema,
  type CreateFlowRequest,
  type FilterOperator,
  type HttpMethod,
  type Step,
  type StepType,
  type UpdateFlowRequest,
} from "@flowlet/shared";

export type MappingRow = {
  key: string;
  output: string;
  path: string;
};

export type DraftStep = {
  key: string;
  type: StepType;
  field: string;
  operator: FilterOperator;
  value: string;
  rows: MappingRow[];
  url: string;
  method: HttpMethod;
};

export type FlowDraft = {
  name: string;
  description: string;
  enabled: boolean;
  steps: DraftStep[];
};

export type FieldErrors = Record<string, string>;

const stepLimit = 5;

export function exampleDraft(): FlowDraft {
  return {
    name: "",
    description: "",
    enabled: true,
    steps: [
      draftStep("filter", "example-filter", {
        field: "order.amount",
        operator: "gt",
        value: "1000",
      }),
      draftStep("transform", "example-transform", {
        rows: [
          mappingRow("orderId", "order.id"),
          mappingRow("total", "order.amount"),
          mappingRow("email", "order.customer.email"),
        ],
      }),
      draftStep("http_request", "example-http", {
        url: "http://localhost:4000/api/mock/receiver",
        method: "POST",
      }),
    ],
  };
}

export function draftFromDetail(flow: {
  name: string;
  description: string | null;
  enabled: boolean;
  steps: Step[];
}): FlowDraft {
  return {
    name: flow.name,
    description: flow.description ?? "",
    enabled: flow.enabled,
    steps: flow.steps.map((step, index) => stepToDraft(step, `loaded-${index}`)),
  };
}

export function emptyStep(type: StepType = "filter"): DraftStep {
  return draftStep(type, crypto.randomUUID());
}

export function validateDraft(
  draft: FlowDraft,
  mode: "create" | "edit",
):
  | { ok: true; body: CreateFlowRequest | UpdateFlowRequest }
  | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  if (draft.steps.length < 1) {
    errors.steps = "Add at least one step";
  }
  if (draft.steps.length > stepLimit) {
    errors.steps = "A flow can have at most 5 steps";
  }

  const steps = draft.steps.map((step, index) => toStep(step, index, errors));
  const description = draft.description === "" ? undefined : draft.description;
  const body = {
    name: draft.name,
    enabled: draft.enabled,
    steps: steps.filter((step): step is Step => step !== null),
    ...(mode === "edit"
      ? { description: draft.description === "" ? null : draft.description }
      : description === undefined
        ? {}
        : { description }),
  };

  const parsed =
    mode === "create"
      ? createFlowRequestSchema.safeParse(body)
      : updateFlowRequestSchema.safeParse(body);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.map(String).join(".");
      if (key.length > 0 && !errors[key]) {
        errors[key] = issue.message;
      }
    }
  }

  if (Object.keys(errors).length > 0 || steps.some((step) => step === null)) {
    return { ok: false, errors };
  }
  if (!parsed.success) {
    return { ok: false, errors };
  }
  return { ok: true, body: parsed.data };
}

export function isStepType(value: string): value is StepType {
  return stepTypeSchema.safeParse(value).success;
}

export function isOperator(value: string): value is FilterOperator {
  return filterOperatorSchema.safeParse(value).success;
}

export function isHttpMethod(value: string): value is HttpMethod {
  return httpMethodSchema.safeParse(value).success;
}

export function formatFilterValue(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  const serialized = JSON.stringify(value);
  return serialized === undefined ? "" : serialized;
}

export function parseFilterValue(input: string): unknown {
  if (input === "") {
    return "";
  }
  try {
    return JSON.parse(input);
  } catch {
    return input;
  }
}

function draftStep(
  type: StepType,
  key: string,
  values: Partial<Omit<DraftStep, "key" | "type">> = {},
): DraftStep {
  return {
    key,
    type,
    field: values.field ?? "",
    operator: values.operator ?? "eq",
    value: values.value ?? "",
    rows: values.rows ?? [mappingRow("", "")],
    url: values.url ?? "",
    method: values.method ?? "POST",
  };
}

function mappingRow(output: string, path: string, key?: string): MappingRow {
  return { key: key ?? `map-${output}-${path}`, output, path };
}

function stepToDraft(step: Step, key: string): DraftStep {
  if (step.type === "filter") {
    return draftStep("filter", key, {
      field: step.field,
      operator: step.operator,
      value: formatFilterValue(step.value),
    });
  }
  if (step.type === "transform") {
    const rows = Object.entries(step.mapping).map(([output, path], rowIndex) =>
      mappingRow(output, path, `${key}-row-${rowIndex}`),
    );
    return draftStep("transform", key, {
      rows: rows.length > 0 ? rows : [mappingRow("", "", `${key}-row-blank`)],
    });
  }
  return draftStep("http_request", key, { url: step.url, method: step.method });
}

function toStep(step: DraftStep, index: number, errors: FieldErrors): Step | null {
  if (step.type === "filter") {
    if (step.field.trim().length === 0) {
      errors[`steps.${index}.field`] = "Enter the field path";
    }
    if (step.value.trim().length === 0) {
      errors[`steps.${index}.value`] = "Enter the comparison value";
    }
    if (errors[`steps.${index}.field`] || errors[`steps.${index}.value`]) {
      return null;
    }
    return {
      type: "filter",
      field: step.field,
      operator: step.operator,
      value: parseFilterValue(step.value),
    };
  }

  if (step.type === "transform") {
    const mapping: Record<string, string> = {};
    const seen = new Set<string>();
    step.rows.forEach((row, rowIndex) => {
      const output = row.output.trim();
      const path = row.path.trim();
      if (output.length === 0 && path.length === 0) {
        return;
      }
      if (output.length === 0 || path.length === 0) {
        errors[`steps.${index}.rows.${rowIndex}`] = "Enter both the output field and the path";
        return;
      }
      if (seen.has(output)) {
        errors[`steps.${index}.rows.${rowIndex}`] = "Output fields must be unique";
        return;
      }
      seen.add(output);
      mapping[output] = path;
    });
    if (Object.keys(mapping).length === 0 && !errors[`steps.${index}.rows.0`]) {
      errors[`steps.${index}.rows`] = "Add at least one mapping";
    }
    if (Object.keys(errors).some((key) => key.startsWith(`steps.${index}.rows`))) {
      return null;
    }
    return { type: "transform", mapping };
  }

  if (step.url.trim().length === 0) {
    errors[`steps.${index}.url`] = "Enter the request URL";
    return null;
  }
  return { type: "http_request", url: step.url, method: step.method };
}
