import { apiErrorSchema, type ApiError } from "@flowlet/shared";

type Parser<T> = {
  safeParse: (
    value: unknown,
  ) => { success: true; data: T } | { success: false };
};

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiError["error"]["details"];

  constructor(
    message: string,
    status: number,
    code: string,
    details: ApiError["error"]["details"],
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function requestParsed<T>(
  path: string,
  schema: Parser<T>,
  init?: RequestInit,
): Promise<T> {
  const body = await requestJson(path, init);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiRequestError("Response did not match the expected shape", 500, "INVALID_RESPONSE", {});
  }
  return parsed.data;
}

export async function requestEmpty(path: string, init?: RequestInit): Promise<void> {
  const response = await fetch(path, withJsonHeaders(init));
  if (response.status === 204) {
    return;
  }
  await throwResponseError(response);
}

async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(path, withJsonHeaders(init));
  if (!response.ok) {
    await throwResponseError(response);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json() as Promise<unknown>;
}

function withJsonHeaders(init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers);
  if (!headers.has("accept")) {
    headers.set("accept", "application/json");
  }
  return { cache: "no-store", ...init, headers };
}

async function throwResponseError(response: Response): Promise<never> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const parsed = apiErrorSchema.safeParse(body);
  if (parsed.success) {
    throw new ApiRequestError(
      parsed.data.error.message,
      response.status,
      parsed.data.error.code,
      parsed.data.error.details,
    );
  }
  throw new ApiRequestError("Request failed", response.status, "REQUEST_FAILED", {});
}

export function fieldErrorsFromDetails(
  details: ApiError["error"]["details"],
): Record<string, string> {
  const fieldErrors = details.fieldErrors;
  if (typeof fieldErrors !== "object" || fieldErrors === null) {
    return {};
  }
  const errors: Record<string, string> = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && typeof messages[0] === "string") {
      errors[key] = messages[0];
    }
  }
  return errors;
}
