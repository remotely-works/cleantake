/** Caps output at 1,800 characters. Supply exact credential values; token patterns alone are not a complete secret scanner. */
export function publicFailure(error, secrets = []) {
  let message = String(error?.message ?? error ?? "Unknown generation error").replace(/\x1b\[[0-9;]*m/g, "");
  for (const secret of secrets.filter(value => typeof value === "string" && value.length > 0)) message = message.replaceAll(secret, "[REDACTED]");
  return message
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, "[REDACTED PRIVATE KEY]")
    .replace(/\b(?:Bearer\s+)[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:sk-[\w-]+|gh[pousr]_[\w]+|github_pat_[\w]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, "[REDACTED]")
    .replace(/([?&](?:token|key|api_key|signature)=)[^\s&"'<>]+/gi, "$1[REDACTED]")
    .replace(/((?:api[-_ ]?key|runner[-_ ]?token|service[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|authorization)\s*["']?\s*[:=]\s*["']?)[^\s,"'<>]+/gi, "$1[REDACTED]")
    .slice(0, 1800);
}

export function failureBlock(error) {
  const message = publicFailure(error);
  const length = Math.max(3, ...[...message.matchAll(/`+/g)].map(match => match[0].length + 1));
  const fence = "`".repeat(length);
  return `${fence}text\n${message}\n${fence}`;
}
