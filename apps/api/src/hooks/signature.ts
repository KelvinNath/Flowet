import { createHmac, timingSafeEqual } from "node:crypto";

const signaturePrefix = "sha256=";

/** Lowercase hex. Verification also accepts uppercase hex of the same digest. */
export function signBody(secret: string, body: Uint8Array): string {
  const digest = createHmac("sha256", secret).update(body).digest("hex");
  return `${signaturePrefix}${digest}`;
}

/**
 * Compares the raw body HMAC with the header. A missing, mistyped, or
 * wrong-length header is invalid. Equal-length digests use a constant-time compare.
 */
export function verifySignature(
  secret: string,
  body: Uint8Array,
  header: string | null | undefined,
): boolean {
  const expected = createHmac("sha256", secret).update(body).digest();
  const provided = decodeSignature(header);
  if (!provided || provided.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(expected, provided);
}

function decodeSignature(header: string | null | undefined): Buffer | null {
  if (!header?.startsWith(signaturePrefix)) {
    return null;
  }
  const hex = header.slice(signaturePrefix.length);
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    return null;
  }
  return Buffer.from(hex, "hex");
}
