const hexColor = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const themeColors = ["ink", "muted", "ground", "surface2", "border", "titleUnderline"];
const text = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const lines = (value, count, limit) => text(value, 2000).split("\n").map(line => text(line, limit)).filter(Boolean).slice(0, count);

/** Return the first family of a font value when it is safe to write into a stylesheet, else an empty string. */
function family(value) {
  const name = text(value, 200).split(",")[0].replace(/["']/g, "").trim();
  return /^[\w -]{1,64}$/.test(name) ? name : "";
}

/**
 * Reduce Cloud's brand reply for a repository to what a PR video uses.
 * Drops every value the film could not render safely and returns null when Cloud has no brand for the repository.
 */
export function normalizeBrand(reply) {
  const source = reply?.brand;
  if (!source || typeof source !== "object") return null;
  const tokens = source.tokens ?? {}, voice = reply.voice ?? {}, cta = reply.cta ?? {};
  const narrator = text(voice.default, 32);
  const spoken = /^[a-z][a-z -]*$/i.test(narrator) && /^[A-Za-z0-9]{16,32}$/.test(voice.id ?? "");
  return {
    theme: source.theme === "dark" ? "dark" : "light",
    colors: Object.fromEntries(["accent", ...themeColors].filter(key => hexColor.test(tokens[key] ?? "")).map(key => [key, tokens[key]])),
    fonts: { display: family(tokens.displayFont), text: family(tokens.bodyFont), mono: family(tokens.monoFont) },
    footerLine: text(tokens.footerLine, 80),
    positioning: text(tokens.positioning, 2000), audience: text(tokens.audience, 2000),
    voice: {
      narrator: spoken ? narrator[0].toUpperCase() + narrator.slice(1) : "", id: spoken ? voice.id : "",
      tone: text(voice.tone, 2000), rules: text(voice.rules, 2000),
    },
    cta: { line: text(cta.line, 140), commands: lines(cta.target, 4, 160) },
  };
}

/**
 * Read the brand Cloud keeps for a repository, using the secret the Worker already shares with Cloud.
 * Returns null when Cloud is not configured, cannot be reached or has no brand for the repository.
 */
export async function cloudBrand(env, repository) {
  if (!env.CLOUD_JOB_URL || !env.CLOUD_SYNC_SECRET) return null;
  try {
    const response = await fetch(`${env.CLOUD_JOB_URL}/brand?${new URLSearchParams({ repo: repository })}`, {
      redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${env.CLOUD_SYNC_SECRET}`, "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return normalizeBrand(await response.json());
  } catch (error) {
    console.error(`Cloud brand for ${repository} is unavailable, so the fixed profile applies:`, error.message);
    return null;
  }
}

/** Return the profile with the brand's narrator, or unchanged when the brand names no known voice. */
export function brandProfile(profile, brand) {
  return brand?.voice.id ? { ...profile, narrator: brand.voice.narrator, voice: brand.voice.id } : profile;
}

/**
 * Return the brand as a film on the given theme can use it.
 * Surface colors and the title underline are drawn for the brand's own theme, so another theme keeps its built-in palette.
 */
export function brandForTheme(brand, theme) {
  if (!brand || brand.theme === theme) return brand;
  return { ...brand, colors: Object.fromEntries(Object.entries(brand.colors).filter(([key]) => !themeColors.includes(key))) };
}
