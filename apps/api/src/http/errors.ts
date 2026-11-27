import type { ApiError } from "@flowlet/shared";

type ParsedValidationError = {
  issues: { message: string }[];
  flatten: () => {
    formErrors: string[];
    fieldErrors: Record<string, string[] | undefined>;
  };
};

export function validationError(error: ParsedValidationError): ApiError {
  const flattened = error.flatten();
  const message = error.issues[0]?.message ?? "Request is invalid";

  return {
    error: {
      code: "VALIDATION_ERROR",
      message,
      details: {
        formErrors: flattened.formErrors,
        fieldErrors: flattened.fieldErrors,
      },
    },
  };
}

export function invalidJsonError(): ApiError {
  return {
    error: {
      code: "VALIDATION_ERROR",
      message: "Request body must be valid JSON",
      details: {},
    },
  };
}

export function emptyPatchError(): ApiError {
  return {
    error: {
      code: "VALIDATION_ERROR",
      message: "At least one of name, description, enabled, or steps is required",
      details: {},
    },
  };
}

export function invalidSignatureError(): ApiError {
  return {
    error: {
      code: "UNAUTHORIZED",
      message: "Invalid webhook signature",
      details: {},
    },
  };
}

export function flowDisabledError(): ApiError {
  return {
    error: {
      code: "CONFLICT",
      message: "Flow is disabled",
      details: {},
    },
  };
}

export function flowNotFoundError(): ApiError {
  return {
    error: {
      code: "NOT_FOUND",
      message: "Flow not found",
      details: {},
    },
  };
}

export function runNotFoundError(): ApiError {
  return {
    error: {
      code: "NOT_FOUND",
      message: "Run not found",
      details: {},
    },
  };
}

export function queryError(message: string): ApiError {
  return {
    error: {
      code: "VALIDATION_ERROR",
      message,
      details: {},
    },
  };
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; error: ApiError }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, error: invalidJsonError() };
  }
}
