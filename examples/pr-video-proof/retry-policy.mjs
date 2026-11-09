// Temporary review fixture: no network requests or production imports.
export async function runWithRetry(send, pause) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = await send();
    if (result.ok) return { status: "complete", attempt };
    if (!result.retryable) return { status: "failed", attempt };
    if (attempt < maxAttempts) await pause(250 * attempt);
  }
  return { status: "failed", attempt: maxAttempts };
}
