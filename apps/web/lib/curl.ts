import { apiPort } from "@flowlet/shared";

/** Exact sample from the assignment. Sign and send this string unchanged. */
export const sampleEventBody =
  '{"event":"order.created","order":{"id":"ORD-1042","amount":4999,"currency":"INR","customer":{"name":"Asha Rao","email":"asha@example.com"}}}';

export function webhookUrl(flowId: string, hostname: string): string {
  const host = hostname.includes(":") ? `[${hostname}]` : hostname;
  return `http://${host}:${apiPort}/api/hooks/${flowId}`;
}

export function buildWebhookCurl(
  url: string,
  rawBody: string,
  signature: string,
): string {
  return [
    `curl -X POST ${shellSingleQuote(url)} \\`,
    `  -H ${shellSingleQuote("Content-Type: application/json")} \\`,
    `  -H ${shellSingleQuote(`X-Flowlet-Signature: ${signature}`)} \\`,
    `  -d ${shellSingleQuote(rawBody)}`,
  ].join("\n");
}

function shellSingleQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
