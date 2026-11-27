"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  filterOperatorSchema,
  flowDetailSchema,
  httpMethodSchema,
  stepTypeSchema,
  type FlowDetail,
} from "@flowlet/shared";
import {
  ApiRequestError,
  fieldErrorsFromDetails,
  requestParsed,
} from "../lib/api";
import {
  draftFromDetail,
  emptyStep,
  exampleDraft,
  isHttpMethod,
  isOperator,
  isStepType,
  validateDraft,
  type DraftStep,
  type FieldErrors,
  type FlowDraft,
  type MappingRow,
} from "../lib/draft";

const operators = filterOperatorSchema.options;
const methods = httpMethodSchema.options;
const stepTypes = stepTypeSchema.options;

export function FlowForm({
  mode,
  initial,
}: {
  mode: "create" | "edit";
  initial?: FlowDetail;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<FlowDraft>(() =>
    initial ? draftFromDetail(initial) : exampleDraft(),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateStep(key: string, patch: Partial<DraftStep>) {
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((step) => (step.key === key ? { ...step, ...patch } : step)),
    }));
  }

  function move(index: number, direction: -1 | 1) {
    setDraft((current) => {
      const next = current.steps.slice();
      const target = index + direction;
      const step = next[index];
      const other = next[target];
      if (!step || !other) {
        return current;
      }
      next[index] = other;
      next[target] = step;
      return { ...current, steps: next };
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess(null);
    setFormError(null);
    const result = validateDraft(draft, mode);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (mode === "create") {
        const created = await requestParsed("/api/flows", flowDetailSchema, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(result.body),
        });
        router.push(`/flows/${created.id}`);
        return;
      }
      if (!initial) {
        setFormError("This flow is not loaded");
        return;
      }
      await requestParsed(`/api/flows/${initial.id}`, flowDetailSchema, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(result.body),
      });
      setSuccess("Flow saved.");
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setFormError(error.message);
        setErrors(fieldErrorsFromDetails(error.details));
      } else {
        setFormError("Could not save the flow");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)}>
      <label htmlFor="flow-name">Name</label>
      <input
        id="flow-name"
        value={draft.name}
        aria-invalid={errors.name ? true : undefined}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
      />
      <FieldError id="flow-name-error" message={errors.name} />

      <label htmlFor="flow-description">Description</label>
      <textarea
        id="flow-description"
        value={draft.description}
        aria-invalid={errors.description ? true : undefined}
        onChange={(event) => setDraft({ ...draft, description: event.target.value })}
      />
      <FieldError id="flow-description-error" message={errors.description} />

      <label htmlFor="flow-enabled">
        <input
          id="flow-enabled"
          type="checkbox"
          checked={draft.enabled}
          onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
        />{" "}
        Enabled
      </label>

      <h2>Steps</h2>
      <FieldError id="flow-steps-error" message={errors.steps} />
      {draft.steps.map((step, index) => (
        <fieldset className="step" key={step.key}>
          <legend>Step {index + 1}</legend>
          <label htmlFor={`${step.key}-type`}>Type</label>
          <select
            id={`${step.key}-type`}
            value={step.type}
            onChange={(event) => {
              if (isStepType(event.target.value)) {
                updateStep(step.key, { ...emptyStep(event.target.value), key: step.key });
              }
            }}
          >
            {stepTypes.map((type) => (
              <option key={type} value={type}>
                {type === "http_request" ? "HTTP request" : type}
              </option>
            ))}
          </select>
          {step.type === "filter" ? (
            <FilterFields step={step} index={index} errors={errors} updateStep={updateStep} />
          ) : null}
          {step.type === "transform" ? (
            <TransformFields step={step} index={index} errors={errors} updateStep={updateStep} />
          ) : null}
          {step.type === "http_request" ? (
            <HttpFields step={step} index={index} errors={errors} updateStep={updateStep} />
          ) : null}
          <div className="step-actions">
            <button type="button" onClick={() => move(index, -1)} disabled={index === 0}>
              Move up
            </button>
            <button
              type="button"
              onClick={() => move(index, 1)}
              disabled={index === draft.steps.length - 1}
            >
              Move down
            </button>
            <button
              type="button"
              onClick={() =>
                setDraft((current) =>
                  current.steps.length === 1
                    ? current
                    : {
                        ...current,
                        steps: current.steps.filter((item) => item.key !== step.key),
                      },
                )
              }
              disabled={draft.steps.length === 1}
            >
              Remove
            </button>
          </div>
        </fieldset>
      ))}
      <div className="actions">
        <button
          type="button"
          disabled={draft.steps.length >= 5}
          onClick={() =>
            setDraft((current) =>
              current.steps.length >= 5
                ? current
                : { ...current, steps: [...current.steps, emptyStep()] },
            )
          }
        >
          Add step
        </button>
      </div>
      {draft.steps.length >= 5 ? <p className="muted">A flow can have at most 5 steps.</p> : null}

      {formError ? <p className="error" role="alert">{formError}</p> : null}
      {success ? <p className="success" role="status">{success}</p> : null}
      <div className="actions">
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create flow" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

function FilterFields({
  step,
  index,
  errors,
  updateStep,
}: StepFields) {
  return (
    <>
      <label htmlFor={`${step.key}-field`}>Field</label>
      <input
        id={`${step.key}-field`}
        value={step.field}
        aria-invalid={errors[`steps.${index}.field`] ? true : undefined}
        onChange={(event) => updateStep(step.key, { field: event.target.value })}
      />
      <FieldError id={`${step.key}-field-error`} message={errors[`steps.${index}.field`]} />
      <label htmlFor={`${step.key}-operator`}>Operator</label>
      <select
        id={`${step.key}-operator`}
        value={step.operator}
        onChange={(event) => {
          if (isOperator(event.target.value)) {
            updateStep(step.key, { operator: event.target.value });
          }
        }}
      >
        {operators.map((operator) => (
          <option key={operator} value={operator}>
            {operator}
          </option>
        ))}
      </select>
      <label htmlFor={`${step.key}-value`}>Value</label>
      <input
        id={`${step.key}-value`}
        value={step.value}
        aria-invalid={errors[`steps.${index}.value`] ? true : undefined}
        onChange={(event) => updateStep(step.key, { value: event.target.value })}
      />
      <p className="muted">Numbers and JSON are parsed. Other text stays a string.</p>
      <FieldError id={`${step.key}-value-error`} message={errors[`steps.${index}.value`]} />
    </>
  );
}

function TransformFields({ step, index, errors, updateStep }: StepFields) {
  function updateRow(rowKey: string, patch: Partial<MappingRow>) {
    updateStep(step.key, {
      rows: step.rows.map((row) => (row.key === rowKey ? { ...row, ...patch } : row)),
    });
  }

  return (
    <>
      <FieldError id={`${step.key}-rows-error`} message={errors[`steps.${index}.rows`]} />
      {step.rows.map((row, rowIndex) => (
        <div key={row.key} className="panel">
          <label htmlFor={`${row.key}-output`}>Output field</label>
          <input
            id={`${row.key}-output`}
            value={row.output}
            onChange={(event) => updateRow(row.key, { output: event.target.value })}
          />
          <label htmlFor={`${row.key}-path`}>Path</label>
          <input
            id={`${row.key}-path`}
            value={row.path}
            onChange={(event) => updateRow(row.key, { path: event.target.value })}
          />
          <FieldError
            id={`${row.key}-error`}
            message={errors[`steps.${index}.rows.${rowIndex}`]}
          />
          <div className="actions">
            <button
              type="button"
              onClick={() =>
                updateStep(step.key, { rows: step.rows.filter((item) => item.key !== row.key) })
              }
              disabled={step.rows.length === 1}
            >
              Remove mapping
            </button>
          </div>
        </div>
      ))}
      <div className="actions">
        <button
          type="button"
          onClick={() =>
            updateStep(step.key, {
              rows: [...step.rows, { key: crypto.randomUUID(), output: "", path: "" }],
            })
          }
        >
          Add mapping
        </button>
      </div>
    </>
  );
}

function HttpFields({ step, index, errors, updateStep }: StepFields) {
  return (
    <>
      <label htmlFor={`${step.key}-url`}>URL</label>
      <input
        id={`${step.key}-url`}
        value={step.url}
        aria-invalid={errors[`steps.${index}.url`] ? true : undefined}
        onChange={(event) => updateStep(step.key, { url: event.target.value })}
      />
      <FieldError id={`${step.key}-url-error`} message={errors[`steps.${index}.url`]} />
      <label htmlFor={`${step.key}-method`}>Method</label>
      <select
        id={`${step.key}-method`}
        value={step.method}
        onChange={(event) => {
          if (isHttpMethod(event.target.value)) {
            updateStep(step.key, { method: event.target.value });
          }
        }}
      >
        {methods.map((method) => (
          <option key={method} value={method}>
            {method}
          </option>
        ))}
      </select>
    </>
  );
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="error">
      {message}
    </p>
  );
}

type StepFields = {
  step: DraftStep;
  index: number;
  errors: FieldErrors;
  updateStep: (key: string, patch: Partial<DraftStep>) => void;
};
