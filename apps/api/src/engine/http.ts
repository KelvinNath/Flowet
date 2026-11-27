import type { HttpRequestStep } from "@flowlet/shared";

/** The brief says 2 KB and does not choose 2000 or 2048. This uses 2048 bytes. */
export const responseBodyLimitBytes = 2048;

/** Production HTTP steps abort after this many milliseconds. */
export const httpTimeoutMs = 5000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type HttpResponseOutput = {
  statusCode: number;
  body: string;
  truncated: boolean;
};

export type HttpStepResult =
  | { ok: true; output: HttpResponseOutput }
  | { ok: false; error: string; output: HttpResponseOutput | null };

export async function performHttpRequest(
  step: HttpRequestStep,
  data: unknown,
  options: { fetch: FetchLike; timeoutMs: number },
): Promise<HttpStepResult> {
  if (!isAbsoluteHttpUrl(step.url)) {
    return {
      ok: false,
      error: "HTTP request URL must be an absolute http or https URL",
      output: null,
    };
  }

  let body: string;
  try {
    const serialized = JSON.stringify(data);
    body = serialized === undefined ? "null" : serialized;
  } catch (error) {
    return {
      ok: false,
      error: `HTTP request body is not JSON: ${errorText(error)}`,
      output: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(
      new DOMException(
        `HTTP request timed out after ${options.timeoutMs}ms`,
        "TimeoutError",
      ),
    );
  }, options.timeoutMs);

  try {
    const response = await options.fetch(step.url, {
      method: step.method,
      headers: { "content-type": "application/json" },
      body,
      signal: controller.signal,
    });
    const output = truncateResponseBody(response.status, await response.text());
    if (!response.ok) {
      return {
        ok: false,
        error: `HTTP request returned status ${response.status}`,
        output,
      };
    }
    return { ok: true, output };
  } catch (error) {
    if (isTimeout(error)) {
      return {
        ok: false,
        error: `HTTP request timed out after ${options.timeoutMs}ms`,
        output: null,
      };
    }
    return {
      ok: false,
      error: `HTTP request failed: ${errorText(error)}`,
      output: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function truncateResponseBody(statusCode: number, body: string): HttpResponseOutput {
  const bytes = new TextEncoder().encode(body);
  if (bytes.byteLength <= responseBodyLimitBytes) {
    return { statusCode, body, truncated: false };
  }

  return {
    statusCode,
    body: new TextDecoder().decode(bytes.subarray(0, responseBodyLimitBytes)),
    truncated: true,
  };
}

function isAbsoluteHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isTimeout(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "Unknown error";
}
