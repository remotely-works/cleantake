import { VOICE_IDS } from "./voices.mjs";

export const BRAND_GROUPS = ["tokens", "voice", "cta", "policy"];

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const KEY = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const MAX_FILE_LENGTH = 64 * 1024;
const MAX_TEXT_LENGTH = 2000;

/**
 * Describe one editable brand field.
 * `path` is its place in brand.json, `kind` picks the control and the validation,
 * `options` lists the choices of a select and `strict` rejects any other value.
 */
function field(path, label, help, kind = "text", options = [], strict = false) {
  return { path, label, help, kind, options, strict };
}

export const BRAND_SECTIONS = [
  {
    id: "identity",
    title: "Identity",
    note: "How the brand is named and signed on screen.",
    fields: [
      field("name", "Brand name", "The name used in copy."),
      field("tokens.wordmark", "Wordmark", "How the name is written in the lockup, usually lowercase."),
      field("tokens.lockup", "Lockup", "The full signature, such as “CleanTake by Remotely”."),
      field("tokens.mark", "Mark", "The brand's own symbol. Name an uploaded asset or describe it."),
      field("tokens.footerLine", "Footer line", "The closing endorsement, such as “A Remotely product”."),
      field("theme", "Default theme", "The ground a video starts on.", "select", ["light", "dark"], true),
    ],
  },
  {
    id: "positioning",
    title: "Positioning",
    note: "What the product is, who it is for and why it wins. Scripts and title cards draw on this.",
    fields: [
      field("tokens.positioning", "One-liner", "The headline claim in sentence case, used on title cards."),
      field("tokens.promise", "Promise", "The sentence that follows the one-liner and says what you get.", "textarea"),
      field("tokens.audience", "Audience", "Who the videos speak to."),
      field("tokens.category", "Category", "What kind of product it is, in the viewer's words."),
      field("tokens.problem", "Problem", "What is wrong with how people do this today.", "textarea"),
      field("tokens.alternatives", "Alternatives", "What people use instead, one per line.", "textarea"),
      field("tokens.differentiators", "Differentiators", "What sets the product apart, one per line.", "textarea"),
      field("tokens.useCases", "Use cases", "The jobs it is used for, one per line.", "textarea"),
    ],
  },
  {
    id: "color",
    title: "Color",
    note: "Hex values. Surfaces carry the frame, ink carries the text and the accent is used sparingly.",
    fields: [
      field("tokens.accent", "Accent", "The color the brand is known by.", "color"),
      field("tokens.accentStrong", "Accent strong", "A darker accent for dots, markers and icons. Keep 3:1 on white.", "color"),
      field("tokens.gradientFrom", "Title gradient start", "Left end of the gradient that colors key words in a title.", "color"),
      field("tokens.gradientTo", "Title gradient end", "Right end of that gradient. Set both ends or neither.", "color"),
      field("tokens.titleUnderline", "Title underline", "A band behind key words instead. It replaces the gradient where it is set.", "color"),
      field("tokens.ink", "Ink", "Text and dark sections.", "color"),
      field("tokens.muted", "Muted", "Secondary text. Keep 4.5:1 on both surfaces.", "color"),
      field("tokens.ground", "Surface", "The main background.", "color"),
      field("tokens.surface2", "Surface 2", "Alternate sections and inner frames.", "color"),
      field("tokens.frame", "Image frame", "The ground behind screenshots, a step darker than Surface.", "color"),
      field("tokens.border", "Border", "Strokes and dividers.", "color"),
    ],
  },
  {
    id: "type",
    title: "Typography",
    note: "Font family names. Upload the font files under Brand assets.",
    fields: [
      field("tokens.displayFont", "Display font", "Titles."),
      field("tokens.bodyFont", "Body font", "Body text, captions and buttons."),
      field("tokens.monoFont", "Mono font", "Overlines and code."),
    ],
  },
  {
    id: "voice",
    title: "Voice",
    note: "Who narrates and how the script should sound.",
    fields: [
      field("voice.default", "Narrator", "The voice used when a video names none.", "select", Object.keys(VOICE_IDS)),
      field("voice.stability", "Delivery", "Creative varies most, robust stays closest to the script.", "select", ["creative", "natural", "robust"]),
      field("voice.model", "Voice model", "The narration model identifier."),
      field("voice.tone", "Writing voice", "How narration and captions should read.", "textarea"),
      field("voice.rules", "Copy rules", "Words and claims to use or avoid, one per line.", "textarea"),
    ],
  },
  {
    id: "cta",
    title: "Call to action",
    note: "What the closing card asks the viewer to do.",
    fields: [
      field("cta.kind", "Kind", "Try for a first use, update for existing users.", "select", ["try", "update"]),
      field("cta.line", "Line", "The sentence shown with the action."),
      field("cta.target", "Target", "A link or the commands to run, one per line.", "textarea"),
    ],
  },
  {
    id: "policy",
    title: "Video defaults",
    note: "Applied to every video unless its brief says otherwise.",
    fields: [
      field("policy.musicOptIn", "Music", "Allow a music bed under the narration.", "toggle"),
      field("policy.authoredResolution", "Authored resolution", "The frame size scenes are built at, such as 1920x1080."),
      field("policy.deliveryScale", "Delivery scale", "Multiplier applied on export. 2 delivers 1080p scenes in 4K.", "number"),
    ],
  },
];

const FIELDS = new Map(BRAND_SECTIONS.flatMap((section) => section.fields).map((entry) => [entry.path, entry]));
const FIELD_ORDER = [...FIELDS.keys()];

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * Read the value at a brand.json path such as `name` or `tokens.accent`.
 */
export function readBrandValue(doc, path) {
  const [head, key] = path.split(".");
  return key === undefined ? doc?.[head] : doc?.[head]?.[key];
}

/**
 * Return a copy of the brand file with one path set.
 * An empty, null or undefined value removes the key, and an emptied group is dropped.
 */
export function writeBrandValue(doc, path, value) {
  const [head, key] = path.split(".");
  const clear = value === undefined || value === null || value === "";
  const next = { ...doc };
  if (key === undefined) {
    if (clear) delete next[head];
    else next[head] = value;
    return next;
  }
  const group = { ...(isRecord(doc?.[head]) ? doc[head] : {}) };
  if (clear) delete group[key];
  else group[key] = value;
  if (Object.keys(group).length) next[head] = group;
  else delete next[head];
  return next;
}

/**
 * List the token keys that no field describes, own keys first, then inherited ones.
 */
export function customTokenKeys(doc, base = null) {
  const keys = [...Object.keys(doc?.tokens || {}), ...Object.keys(base?.tokens || {})];
  return [...new Set(keys)].filter((key) => !FIELDS.has(`tokens.${key}`));
}

/**
 * Count the values a brand file sets, which for a repository is its number of overrides.
 */
export function countBrandValues(doc) {
  const groups = BRAND_GROUPS.reduce((total, group) => total + Object.keys(doc?.[group] || {}).length, 0);
  return groups + (doc?.name ? 1 : 0) + (doc?.theme ? 1 : 0);
}

/**
 * Layer a repository brand file over the organization one.
 * Every key the repository leaves out keeps the organization value.
 */
export function mergeBrandFiles(base, override) {
  const merged = {};
  const name = override?.name || base?.name;
  const theme = override?.theme || base?.theme;
  if (name) merged.name = name;
  if (theme) merged.theme = theme;
  for (const group of BRAND_GROUPS) {
    const values = { ...(base?.[group] || {}), ...(override?.[group] || {}) };
    if (Object.keys(values).length) merged[group] = values;
  }
  return merged;
}

/**
 * Check one value against the field that describes it and return an error message or null.
 */
function fieldError(entry, value) {
  if (entry.kind === "color") return isHexColor(value) ? null : `${entry.label} must be a hex color such as #5047E2.`;
  if (entry.kind === "toggle") return typeof value === "boolean" ? null : `${entry.label} must be true or false.`;
  if (entry.kind === "number") return typeof value === "number" && Number.isFinite(value) && value > 0 ? null : `${entry.label} must be a number above zero.`;
  if (typeof value !== "string") return `${entry.label} must be text.`;
  if (value.length > MAX_TEXT_LENGTH) return `${entry.label} is longer than ${MAX_TEXT_LENGTH} characters.`;
  if (entry.strict && !entry.options.includes(value)) return `${entry.label} must be one of: ${entry.options.join(", ")}.`;
  return null;
}

/**
 * Parse and validate brand.json, given as text or as an already parsed object.
 * Returns the normalized file in `doc` and a list of `errors`; the file is usable only when the list is empty.
 * Keys no field describes are kept as they are, so teams can carry their own tokens.
 */
export function parseBrandFile(source) {
  let raw = source;
  if (typeof source === "string") {
    if (source.length > MAX_FILE_LENGTH) return { doc: {}, errors: ["brand.json is larger than 64 KB."] };
    try {
      raw = JSON.parse(source);
    } catch (error) {
      return { doc: {}, errors: [`brand.json is not valid JSON. ${error.message}`] };
    }
  }
  if (!isRecord(raw)) return { doc: {}, errors: ["brand.json must be a JSON object."] };

  const errors = [];
  const doc = {};
  const sections = ["name", "theme", ...BRAND_GROUPS];
  for (const key of Object.keys(raw)) {
    if (!sections.includes(key)) errors.push(`Unknown section “${key}”. Use ${sections.join(", ")}.`);
  }
  for (const path of ["name", "theme"]) {
    const value = typeof raw[path] === "string" ? raw[path].trim() : raw[path];
    if (value === undefined || value === null || value === "") continue;
    const problem = fieldError(FIELDS.get(path), value);
    if (problem) errors.push(problem);
    else doc[path] = value;
  }
  for (const group of BRAND_GROUPS) {
    if (raw[group] === undefined || raw[group] === null) continue;
    if (!isRecord(raw[group])) {
      errors.push(`“${group}” must be an object of named values.`);
      continue;
    }
    const values = {};
    for (const [key, entry] of Object.entries(raw[group])) {
      const value = typeof entry === "string" ? entry.trim() : entry;
      if (value === undefined || value === null || value === "") continue;
      if (!KEY.test(key)) {
        errors.push(`“${group}.${key}” is not a valid name. Start with a letter and use letters, digits, hyphens or underscores.`);
        continue;
      }
      const known = FIELDS.get(`${group}.${key}`);
      const problem = known ? fieldError(known, value) : null;
      if (problem) errors.push(problem);
      else values[key] = known?.kind === "color" ? value.toUpperCase() : value;
    }
    if (Object.keys(values).length) doc[group] = values;
  }
  return { doc, errors };
}

/**
 * Serialize a brand file the way it is shown, copied and downloaded.
 * Sections and described fields keep the order of the editor, and custom keys follow alphabetically,
 * so the text is the same however the values were stored.
 */
export function stringifyBrandFile(doc) {
  const position = (group, key) => {
    const index = FIELD_ORDER.indexOf(`${group}.${key}`);
    return index === -1 ? FIELD_ORDER.length : index;
  };
  const ordered = {};
  for (const key of ["name", "theme", ...BRAND_GROUPS]) {
    const value = doc?.[key];
    if (value === undefined) continue;
    if (!BRAND_GROUPS.includes(key) || !isRecord(value)) {
      ordered[key] = value;
      continue;
    }
    const keys = Object.keys(value).sort((a, b) => position(key, a) - position(key, b) || a.localeCompare(b));
    ordered[key] = Object.fromEntries(keys.map((name) => [name, value[name]]));
  }
  return JSON.stringify(ordered, null, 2) + "\n";
}

/**
 * Tell whether a value is a hex color the brand file accepts.
 */
export function isHexColor(value) {
  return typeof value === "string" && HEX_COLOR.test(value);
}

/**
 * Build the brand file stored in an org_brands or repo_brands row.
 */
export function brandFileFromRow(row) {
  const doc = {};
  if (row?.name) doc.name = row.name;
  if (row?.theme_default) doc.theme = row.theme_default;
  for (const group of BRAND_GROUPS) {
    const values = row?.[`${group}_json`];
    if (isRecord(values) && Object.keys(values).length) doc[group] = values;
  }
  return doc;
}

/**
 * Turn a validated brand file into the columns of its row.
 * A repository row keeps name and theme empty when the file leaves them to the organization.
 */
export function brandRowFromFile(doc, { repo = false } = {}) {
  return {
    name: doc.name ?? (repo ? null : "default"),
    theme_default: doc.theme ?? (repo ? null : "light"),
    tokens_json: doc.tokens || {},
    voice_json: doc.voice || {},
    cta_json: doc.cta || {},
    policy_json: doc.policy || {},
  };
}
