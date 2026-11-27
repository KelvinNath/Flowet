import { expect, test } from "bun:test";
import { signBody, verifySignature } from "./signature";

const secret = "test-secret";

test("a signature matches the raw bytes and not a re-serialized body", () => {
  const raw = new TextEncoder().encode('{"amount":  4999}');
  const compact = new TextEncoder().encode(JSON.stringify(JSON.parse(new TextDecoder().decode(raw))));
  expect(new TextDecoder().decode(compact)).not.toBe(new TextDecoder().decode(raw));

  const header = signBody(secret, raw);
  expect(header.startsWith("sha256=")).toBe(true);
  expect(verifySignature(secret, raw, header)).toBe(true);
  expect(verifySignature(secret, compact, header)).toBe(false);
  expect(verifySignature("other-secret", raw, header)).toBe(false);
});

test("verification accepts either hex case and rejects malformed headers", () => {
  const body = new TextEncoder().encode("{}");
  const header = signBody(secret, body);
  const uppercase = `sha256=${header.slice("sha256=".length).toUpperCase()}`;

  expect(verifySignature(secret, body, uppercase)).toBe(true);
  expect(verifySignature(secret, body, undefined)).toBe(false);
  expect(verifySignature(secret, body, "sha256=")).toBe(false);
  expect(verifySignature(secret, body, "sha256=xyz")).toBe(false);
  expect(verifySignature(secret, body, `sha256=${"g".repeat(64)}`)).toBe(false);
  expect(verifySignature(secret, body, "md5=abcd")).toBe(false);
});
