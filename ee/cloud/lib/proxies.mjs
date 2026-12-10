import { checkSpendCap, recordUsage } from "./billing.mjs";
import { resolveOrgConfig } from "./brand.mjs";

const VOICE_IDS = {
  sarah: "EXAVITQu4vr4xnSDxMaL",
  jessica: "cgSgspJ2msm6clMCkdW9",
  bella: "hpp4J3VqNfWAUOO0d1Us",
  matilda: "XrExE9yKIg1WjnnlVkGX",
  alice: "Xb7hH8MSUJpSbSDYk0k2",
  lily: "pFZP5JQG7iQjIQuC4Bku",
  george: "JBFqnCBsd6RMkjVDRZzb",
  daniel: "onwK4e9ZLuTAKqWW03F9",
  roger: "CwhRBWXzGAHq8TQ4Fs17",
  will: "bIHbv24MWmeRgasZH58o",
  chris: "iP95p4xoKVk53GoZ742B",
  eric: "cjVigY5qzO86Huf0OWal",
  brian: "nPczCjzI2devNBz1zQrb",
  river: "SAz9YHcvj6GT2YYXdXww",
};

const STABILITY_MAP = { creative: 0.0, natural: 0.5, robust: 1.0 };

function charsToWords(alignment) {
  if (!alignment?.characters?.length) return [];
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  const words = [];
  let buf = "", start = null, end = null;
  let inBracket = false;
  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    if (ch === "[") { inBracket = true; continue; }
    if (ch === "]") { inBracket = false; continue; }
    if (inBracket) continue;
    if (/\s/.test(ch)) {
      if (buf) { words.push({ word: buf, start, end }); buf = ""; start = null; end = null; }
    } else {
      if (start === null) start = Number(starts[i] ?? 0);
      end = Number(ends[i] ?? start);
      buf += ch;
    }
  }
  if (buf) words.push({ word: buf, start, end });
  return words;
}

/**
 * Managed ElevenLabs v3 voice narration proxy.
 * Uses the company/org ElevenLabs key server-side, enforces org spend caps, and logs exact char usage.
 */
export async function proxyNarrate(sql, ctx, { text, voice, stability = "natural", model = "eleven_v3", repositoryId = null }, fetchImpl = fetch) {
  const cleanText = String(text || "").trim();
  if (!cleanText) throw Object.assign(new Error("Missing narration text."), { status: 400 });
  if (cleanText.length > 8000) throw Object.assign(new Error("Narration text exceeds 8000 character limit."), { status: 400 });

  await checkSpendCap(sql, ctx.org_id);
  const cfg = await resolveOrgConfig(sql, ctx.org_id);
  const voiceKey = voice || cfg.voice?.default || "sarah";
  const voiceId = VOICE_IDS[voiceKey.toLowerCase()] || voiceKey;

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw Object.assign(new Error("Cloud ElevenLabs provider is not configured (missing ELEVENLABS_API_KEY)."), { status: 503 });

  const base = (process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io").replace(/\/+$/, "");
  const endpoint = `${base}/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=pcm_48000`;
  const resp = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      text: cleanText,
      model_id: model,
      voice_settings: { stability: STABILITY_MAP[stability] ?? 0.5 },
    }),
  });
  if (!resp.ok) {
    const detail = (await resp.text()).slice(0, 300);
    throw Object.assign(new Error(`Upstream ElevenLabs error (${resp.status}): ${detail}`), { status: 502 });
  }
  const data = await resp.json();
  const audioBase64 = data.audio_base64;
  if (!audioBase64) throw Object.assign(new Error("Upstream ElevenLabs returned no audio_base64."), { status: 502 });

  // Wrap raw 48kHz 16-bit mono PCM into a standard WAV container if not already RIFF/WAV
  const rawBytes = Buffer.from(audioBase64, "base64");
  const wavBytes = rawBytes.subarray(0, 4).toString("ascii") === "RIFF" ? rawBytes : pcmToWav(rawBytes, 48000, 1, 16);
  const words = Array.isArray(data.words) ? data.words : charsToWords(data.normalized_alignment || data.alignment);

  const estimatedCostCents = Math.max(1, Math.ceil((cleanText.length / 1000) * 20));
  await recordUsage(sql, {
    orgId: ctx.org_id,
    userId: ctx.user_id,
    repositoryId,
    kind: "voice",
    units: cleanText.length,
    unitType: "characters",
    estimatedCostCents,
    metadata: { voice: voiceKey, model, stability, wordCount: words.length },
  });

  return {
    audio_base64: wavBytes.toString("base64"),
    words,
    voice: voiceKey,
    model,
    characters: cleanText.length,
  };
}

function pcmToWav(pcm, sampleRate, channels, bitsPerSample) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/**
 * Managed OpenRouter film-planning proxy (zero data retention, org metered).
 */
export async function proxyPlan(sql, ctx, { messages, model = "anthropic/claude-sonnet-4.5", response_format, tools, tool_choice, max_tokens, repositoryId = null }, fetchImpl = fetch) {
  if (!Array.isArray(messages) || !messages.length) {
    throw Object.assign(new Error("Missing messages array for /v1/plan."), { status: 400 });
  }
  await checkSpendCap(sql, ctx.org_id);
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw Object.assign(new Error("Cloud OpenRouter provider is not configured (missing OPENROUTER_API_KEY)."), { status: 503 });

  const resp = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://cleantake.dev",
      "X-Title": "CleanTake Cloud",
    },
    body: JSON.stringify({
      model,
      messages,
      ...(response_format ? { response_format } : {}),
      ...(Array.isArray(tools) && tools.length ? { tools } : {}),
      ...(tool_choice ? { tool_choice } : {}),
      ...(Number.isInteger(max_tokens) && max_tokens > 0 ? { max_tokens: Math.min(max_tokens, 32000) } : {}),
      provider: { data_collection: "deny" },
    }),
  });
  if (!resp.ok) {
    const detail = (await resp.text()).slice(0, 300);
    throw Object.assign(new Error(`Upstream OpenRouter error (${resp.status}): ${detail}`), { status: 502 });
  }
  const result = await resp.json();
  const totalTokens = Number(result.usage?.total_tokens || 0);
  const estimatedCostCents = Math.max(1, Math.ceil((totalTokens / 1000) * 2));
  await recordUsage(sql, {
    orgId: ctx.org_id,
    userId: ctx.user_id,
    repositoryId,
    kind: "plan",
    units: totalTokens,
    unitType: "tokens",
    estimatedCostCents,
    metadata: { model },
  });
  return result;
}
