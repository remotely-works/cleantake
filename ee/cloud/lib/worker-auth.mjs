import { timingSafeEqual } from "node:crypto";

/** Return true when the request carries the shared worker secret, or when no secret is configured. */
export function isWorkerRequest(request) {
  const secret = process.env.WORKER_SECRET;
  if (!secret) return true;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") || "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
