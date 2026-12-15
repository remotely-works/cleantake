import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { brandRowFromFile, parseBrandFile } from "../lib/brand-file.mjs";
import { upsertRepoBrand } from "../lib/brand.mjs";
import { getSql, closeSql } from "./client.mjs";
import { runMigrations } from "./migrate.mjs";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/**
 * Load a seed brand file from db/brands and return the columns of its row.
 */
function seedBrand(name, { repo = false } = {}) {
  const file = fileURLToPath(new URL(`./brands/${name}.json`, import.meta.url));
  const { doc, errors } = parseBrandFile(readFileSync(file, "utf8"));
  if (errors.length) throw new Error(`${file}: ${errors.join(" ")}`);
  return brandRowFromFile(doc, { repo });
}

export const REMOTELY_REPOS = [
  { full_name: "remotely-works/hindsight", name: "hindsight", pr_videos_enabled: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/platform", name: "platform", pr_videos_enabled: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/cleantake", name: "cleantake", pr_videos_enabled: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/skunkworks-experiements", name: "skunkworks-experiements", pr_videos_enabled: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/remotely-automations", name: "remotely-automations", pr_videos_enabled: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/select-mage", name: "select-mage", connection_mode: "repo_webhook", pr_videos_enabled: false, slack_notifications_enabled: true },
];

const remotelyLightLook = JSON.stringify({
  name: "remotely-light",
  from: "cleantake neutral starter with Remotely reference assets; not an official full-frame specification",
  color: {
    ground: "#FFFFFF",
    deep: "#F5F5F5",
    card: "#FAFAFA",
    line: "#D9D9D9",
    mute: "#666666",
    ink: "#14151F",
    accent: "#5047E2",
    accent2: "#737373",
  },
  type: {
    display: { face: "Inter", preferred_face: "Roobert", weight: 600, tracking: 0 },
    text: { face: "Inter", weight: 400, tracking: 0 },
    mono: { face: "Geist Mono", weight: 400, tracking: 0 },
  },
}, null, 2) + "\n";

const remotelyDarkLook = JSON.stringify({
  name: "remotely-dark",
  from: "cleantake neutral dark starter with Remotely reference assets; not an official full-frame specification",
  color: {
    ground: "#000000",
    deep: "#141414",
    card: "#202020",
    line: "#444444",
    mute: "#B5B5B5",
    ink: "#FFFFFF",
    accent: "#5047E2",
    accent2: "#B5B5B5",
  },
  type: {
    display: { face: "Inter", preferred_face: "Roobert", weight: 600, tracking: 0 },
    text: { face: "Inter", weight: 400, tracking: 0 },
    mono: { face: "Geist Mono", weight: 400, tracking: 0 },
  },
}, null, 2) + "\n";

const remotelyBrandCss = `:root {
  --accent-stripe: var(--accent, #5047E2);
  --progress-color: var(--accent, #5047E2);
}
`;

const cleantakeBrandCss = `:root {
  --title-underline: #E4F222;
  --progress-color: #E4F222;
}
`;

const hindsightLightLook = JSON.stringify({
  name: "hindsight-light",
  from: "remotely-works/hindsight apps/web/src/lib/components/ui/theme.css",
  color: {
    ground: "#F6F6F4",
    deep: "#FBFBFA",
    card: "#FFFFFF",
    line: "#E6E6E3",
    mute: "#656461",
    ink: "#191918",
    accent: "#6E56CF",
    accent2: "#0F7B6C",
  },
  type: {
    display: { face: "Inter", preferred_face: "Roobert", weight: 600, tracking: -0.026 },
    text: { face: "Inter", weight: 400, tracking: -0.01 },
    mono: { face: "Geist Mono", weight: 400, tracking: 0 },
  },
}, null, 2) + "\n";

const hindsightBrandCss = `:root {
  --progress-color: #6E56CF;
  --radius-card: 20px;
}
`;

export async function seedDatabase(sql = getSql()) {
  await runMigrations(sql);

  const orgId = "org_remotely_works";
  await sql`
    INSERT INTO orgs (
      id, slug, name, github_org, subscription_status, seat_limit,
      monthly_spend_cap_cents, retention_days, slack_channel_name
    ) VALUES (
      ${orgId}, 'remotely-works', 'Remotely Works', 'remotely-works', 'active', 50,
      50000, 90, '#video-pr-updates'
    )
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      github_org = EXCLUDED.github_org,
      slack_channel_name = COALESCE(orgs.slack_channel_name, EXCLUDED.slack_channel_name),
      updated_at = NOW()
  `;

  const orgFiles = [
    { path: "look-light.json", content_base64: Buffer.from(remotelyLightLook).toString("base64"), sha256: sha256(remotelyLightLook) },
    { path: "look-dark.json", content_base64: Buffer.from(remotelyDarkLook).toString("base64"), sha256: sha256(remotelyDarkLook) },
    { path: "brand.css", content_base64: Buffer.from(remotelyBrandCss).toString("base64"), sha256: sha256(remotelyBrandCss) },
  ];

  const orgBrand = seedBrand("remotely");
  await sql`
    INSERT INTO org_brands (id, org_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'brand_remotely_works',
      ${orgId},
      ${orgBrand.name},
      ${orgBrand.theme_default},
      ${sql.json(orgBrand.tokens_json)},
      ${sql.json(orgBrand.voice_json)},
      ${sql.json(orgBrand.cta_json)},
      ${sql.json(orgBrand.policy_json)},
      ${sql.json(orgFiles)}
    )
    ON CONFLICT (org_id) DO UPDATE SET
      tokens_json = EXCLUDED.tokens_json,
      voice_json = EXCLUDED.voice_json,
      policy_json = EXCLUDED.policy_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
  `;

  const repoIds = new Map();
  for (const repo of REMOTELY_REPOS) {
    const repoId = `repo_${repo.name.replace(/[^a-z0-9]+/gi, "_")}`;
    await sql`
      INSERT INTO repositories (
        id, org_id, full_name, name, default_branch, is_private, connected, connection_mode,
        pr_videos_enabled, slack_notifications_enabled
      ) VALUES (
        ${repoId}, ${orgId}, ${repo.full_name}, ${repo.name}, 'main', TRUE, TRUE, ${repo.connection_mode ?? "none"},
        ${repo.pr_videos_enabled}, ${repo.slack_notifications_enabled}
      )
      ON CONFLICT (org_id, full_name) DO UPDATE SET
        pr_videos_enabled = EXCLUDED.pr_videos_enabled,
        slack_notifications_enabled = EXCLUDED.slack_notifications_enabled,
        updated_at = NOW()
    `;
    repoIds.set(repo.name, repoId);
  }

  // Repo-specific brand override: Hindsight (inherits Remotely fonts + footer, overrides palette, mark, CTA)
  const hindsightFiles = [
    { path: "look-light.json", content_base64: Buffer.from(hindsightLightLook).toString("base64"), sha256: sha256(hindsightLightLook) },
    { path: "brand.css", content_base64: Buffer.from(hindsightBrandCss).toString("base64"), sha256: sha256(hindsightBrandCss) },
  ];
  const hindsightBrand = seedBrand("hindsight", { repo: true });
  await sql`
    INSERT INTO repo_brands (id, repository_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'rbrand_hindsight',
      ${repoIds.get("hindsight")},
      ${hindsightBrand.name},
      ${hindsightBrand.theme_default},
      ${sql.json(hindsightBrand.tokens_json)},
      ${sql.json(hindsightBrand.voice_json)},
      ${sql.json(hindsightBrand.cta_json)},
      ${sql.json(hindsightBrand.policy_json)},
      ${sql.json(hindsightFiles)}
    )
    ON CONFLICT (repository_id) DO UPDATE SET
      tokens_json = EXCLUDED.tokens_json,
      cta_json = EXCLUDED.cta_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
  `;

  // Repo-specific brand override: CleanTake (inherits Remotely design system, overrides Update CTA)
  const cleantakeBrand = seedBrand("cleantake", { repo: true });
  const cleantakeFiles = [
    { path: "brand.css", content_base64: Buffer.from(cleantakeBrandCss).toString("base64"), sha256: sha256(cleantakeBrandCss) },
  ];
  await sql`
    INSERT INTO repo_brands (id, repository_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'rbrand_cleantake',
      ${repoIds.get("cleantake")},
      ${cleantakeBrand.name},
      ${cleantakeBrand.theme_default},
      ${sql.json(cleantakeBrand.tokens_json)},
      ${sql.json(cleantakeBrand.voice_json)},
      ${sql.json(cleantakeBrand.cta_json)},
      ${sql.json(cleantakeBrand.policy_json)},
      ${sql.json(cleantakeFiles)}
    )
    ON CONFLICT (repository_id) DO UPDATE SET
      tokens_json = EXCLUDED.tokens_json,
      cta_json = EXCLUDED.cta_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
  `;

  const selectMageFiles = ["brand.css", "look-light.json", "look-dark.json", "select-mage.md", "select-mage.png"];
  await upsertRepoBrand(sql, orgId, "remotely-works/select-mage", {
    ...seedBrand("select-mage", { repo: true }),
    files_json: selectMageFiles.map(path => {
      const bytes = readFileSync(new URL(`./brands/select-mage/${path}`, import.meta.url));
      return { path, content_base64: bytes.toString("base64"), sha256: sha256(bytes) };
    }),
  });

  await sql`
    INSERT INTO users (id, email, name)
    VALUES ('user_remotely_admin', 'admin@remotely.works', 'Remotely Admin')
    ON CONFLICT (email) DO NOTHING
  `;
  await sql`
    INSERT INTO memberships (org_id, user_id, role)
    VALUES (${orgId}, 'user_remotely_admin', 'admin')
    ON CONFLICT (org_id, user_id) DO NOTHING
  `;

  return { orgId, repoCount: REMOTELY_REPOS.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const res = await seedDatabase();
    console.log(`Seeded org ${res.orgId} with ${res.repoCount} active repositories and brand overrides.`);
  } finally {
    await closeSql();
  }
}
