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
  validateDraft,
  type DraftStep,
  type FieldErrors,
  type FlowDraft,
  type MappingRow,
} from "../lib/draft";
import { Button } from "./ui/button";
import { Field, FieldError, fieldClass } from "./ui/field";
import { StepCard, stepLabel } from "./ui/step-card";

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
      const firstKey = Object.keys(result.errors)[0];
      if (firstKey) {
        const fieldId = fieldIdForError(firstKey, draft);
        window.setTimeout(() => {
          const field = document.getElementById(fieldId);
          field?.scrollIntoView({ block: "center" });
          if (field instanceof HTMLElement) {
            field.focus();
          }
        }, 0);
      }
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
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4">
      <section className="rounded-[12px] border border-line bg-white p-4 shadow-sm">
        <Field label="Name" htmlFor="flow-name">
          <input
            id="flow-name"
            className={fieldClass}
            value={draft.name}
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Field>
        <FieldError id="flow-name-error" message={errors.name} />

        <Field label="Description" htmlFor="flow-description">
          <textarea
            id="flow-description"
            className={`${fieldClass} min-h-24`}
            value={draft.description}
            aria-invalid={errors.description ? true : undefined}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </Field>
        <FieldError id="flow-description-error" message={errors.description} />

        <label htmlFor="flow-enabled" className="mt-4 flex items-center gap-2 text-sm font-medium text-ink">
          <input
            id="flow-enabled"
            className="h-4 w-4 accent-brand"
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          Enabled
        </label>
      </section>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Steps</h2>
        <Button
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
        </Button>
      </div>
      <FieldError id="flow-steps-error" message={errors.steps} />
      <div className="space-y-3">
        {draft.steps.map((step, index) => (
          <StepCard
            key={step.key}
            index={index}
            type={step.type}
            actions={
              <>
                <Button onClick={() => move(index, -1)} disabled={index === 0}>
                  Move up
                </Button>
                <Button onClick={() => move(index, 1)} disabled={index === draft.steps.length - 1}>
                  Move down
                </Button>
                <Button
                  variant="danger"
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
                </Button>
              </>
            }
          >
            <div className="mt-3">
              <p id={`${step.key}-type-label`} className="mb-1.5 text-sm font-medium text-ink">
                Type
              </p>
              <div role="radiogroup" aria-labelledby={`${step.key}-type-label`} className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                {stepTypes.map((type) => {
                  const selected = step.type === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        if (type !== step.type) {
                          updateStep(step.key, { ...emptyStep(type), key: step.key });
                        }
                      }}
                      className={
                        selected
                          ? "rounded-[10px] border border-brand bg-violet-50 px-2 py-2 text-xs font-medium text-brand"
                          : "rounded-[10px] border border-line bg-white px-2 py-2 text-xs font-medium text-muted hover:text-ink"
                      }
                    >
                      {stepLabel(type)}
                    </button>
                  );
                })}
              </div>
            </div>
            {step.type === "filter" ? (
              <FilterFields step={step} index={index} errors={errors} updateStep={updateStep} />
            ) : null}
            {step.type === "transform" ? (
              <TransformFields step={step} index={index} errors={errors} updateStep={updateStep} />
            ) : null}
            {step.type === "http_request" ? (
              <HttpFields step={step} index={index} errors={errors} updateStep={updateStep} />
            ) : null}
          </StepCard>
        ))}
      </div>
      {draft.steps.length >= 5 ? <p className="text-sm text-muted">A flow can have at most 5 steps.</p> : null}

      <div className="sticky bottom-3 z-10 rounded-[12px] border border-line bg-white/95 p-3 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{draft.steps.length} of 5 steps</p>
          <Button variant="primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : mode === "create" ? "Create flow" : "Save changes"}
          </Button>
        </div>
        {formError || firstFieldError(errors) ? (
          <p className="mt-2 text-sm text-red-700" role="alert">
            {formError ?? firstFieldError(errors)}
          </p>
        ) : null}
        {success ? (
          <p className="mt-2 text-sm text-emerald-700" role="status">
            {success}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function firstFieldError(errors: FieldErrors): string | undefined {
  return Object.values(errors)[0];
}

function fieldIdForError(key: string, draft: FlowDraft): string {
  if (key === "description") {
    return "flow-description";
  }
  if (key === "steps") {
    return "flow-steps-error";
  }
  const match = /^steps\.(\d+)\.(field|value|url|rows)(?:\.(\d+))?/.exec(key);
  if (!match) {
    return "flow-name";
  }
  const step = draft.steps[Number(match[1])];
  if (!step) {
    return "flow-name";
  }
  if (match[2] === "field") {
    return `${step.key}-field`;
  }
  if (match[2] === "value") {
    return `${step.key}-value`;
  }
  if (match[2] === "url") {
    return `${step.key}-url`;
  }
  const row = match[3] ? step.rows[Number(match[3])] : undefined;
  return row ? `${row.key}-output` : `${step.key}-rows-error`;
}

function FilterFields({
  step,
  index,
  errors,
  updateStep,
}: StepFields) {
  return (
    <>
      <Field label="Field" htmlFor={`${step.key}-field`}>
        <input
          id={`${step.key}-field`}
          className={fieldClass}
          value={step.field}
          aria-invalid={errors[`steps.${index}.field`] ? true : undefined}
          onChange={(event) => updateStep(step.key, { field: event.target.value })}
        />
      </Field>
      <FieldError id={`${step.key}-field-error`} message={errors[`steps.${index}.field`]} />
      <Field label="Operator" htmlFor={`${step.key}-operator`}>
        <select
          id={`${step.key}-operator`}
          className={fieldClass}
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
      </Field>
      <Field
        label="Value"
        htmlFor={`${step.key}-value`}
        hint="Numbers and JSON are parsed. Other text stays a string."
      >
        <input
          id={`${step.key}-value`}
          className={fieldClass}
          value={step.value}
          aria-invalid={errors[`steps.${index}.value`] ? true : undefined}
          onChange={(event) => updateStep(step.key, { value: event.target.value })}
        />
      </Field>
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
      <div className="mt-3 space-y-3">
        {step.rows.map((row, rowIndex) => (
          <div key={row.key} className="rounded-[10px] border border-line bg-canvas/50 p-3">
            <Field label="Output field" htmlFor={`${row.key}-output`}>
              <input
                id={`${row.key}-output`}
                className={fieldClass}
                value={row.output}
                onChange={(event) => updateRow(row.key, { output: event.target.value })}
              />
            </Field>
            <Field label="Path" htmlFor={`${row.key}-path`}>
              <input
                id={`${row.key}-path`}
                className={fieldClass}
                value={row.path}
                onChange={(event) => updateRow(row.key, { path: event.target.value })}
              />
            </Field>
            <FieldError
              id={`${row.key}-error`}
              message={errors[`steps.${index}.rows.${rowIndex}`]}
            />
            <div className="mt-3">
              <Button
                onClick={() =>
                  updateStep(step.key, { rows: step.rows.filter((item) => item.key !== row.key) })
                }
                disabled={step.rows.length === 1}
              >
                Remove mapping
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <Button
          onClick={() =>
            updateStep(step.key, {
              rows: [...step.rows, { key: crypto.randomUUID(), output: "", path: "" }],
            })
          }
        >
          Add mapping
        </Button>
      </div>
    </>
  );
}

function HttpFields({ step, index, errors, updateStep }: StepFields) {
  return (
    <>
      <Field label="URL" htmlFor={`${step.key}-url`}>
        <input
          id={`${step.key}-url`}
          className={fieldClass}
          value={step.url}
          aria-invalid={errors[`steps.${index}.url`] ? true : undefined}
          onChange={(event) => updateStep(step.key, { url: event.target.value })}
        />
      </Field>
      <FieldError id={`${step.key}-url-error`} message={errors[`steps.${index}.url`]} />
      <Field label="Method" htmlFor={`${step.key}-method`}>
        <select
          id={`${step.key}-method`}
          className={fieldClass}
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
      </Field>
    </>
  );
}

type StepFields = {
  step: DraftStep;
  index: number;
  errors: FieldErrors;
  updateStep: (key: string, patch: Partial<DraftStep>) => void;
};
