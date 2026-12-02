import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSql, closeSql } from "./client.mjs";
import { runMigrations } from "./migrate.mjs";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

export const REMOTELY_REPOS = [
  { full_name: "remotely-works/hindsight", name: "hindsight", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/platform", name: "platform", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/cleantake", name: "cleantake", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/skunkworks-experiements", name: "skunkworks-experiements", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/remotely-automations", name: "remotely-automations", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
  { full_name: "remotely-works/select-mage", name: "select-mage", pr_videos_enabled: true, storyboard_auto_update: true, slack_notifications_enabled: true },
];

const remotelyLightLook = JSON.stringify({
  name: "remotely-light",
  from: "Remotely Products Design System",
  color: {
    ground: "#FFFFFF",
    deep: "#F6F6F4",
    card: "#FFFFFF",
    line: "#E5E5E1",
    mute: "#656461",
    ink: "#191918",
    accent: "#5047E2",
    accent2: "#E4F222",
  },
  type: {
    display: { face: "Inter", preferred_face: "Roobert", weight: 600, tracking: -0.025 },
    text: { face: "Inter", weight: 400, tracking: -0.01 },
    mono: { face: "Geist Mono", weight: 400, tracking: 0 },
  },
}, null, 2) + "\n";

const remotelyDarkLook = JSON.stringify({
  name: "remotely-dark",
  from: "Remotely Products Design System",
  color: {
    ground: "#191918",
    deep: "#232322",
    card: "#2A2A28",
    line: "#3A3A36",
    mute: "#B5B4AE",
    ink: "#F6F6F4",
    accent: "#9E8CFC",
    accent2: "#E4F222",
  },
  type: {
    display: { face: "Inter", preferred_face: "Roobert", weight: 600, tracking: -0.025 },
    text: { face: "Inter", weight: 400, tracking: -0.01 },
    mono: { face: "Geist Mono", weight: 400, tracking: 0 },
  },
}, null, 2) + "\n";

const remotelyBrandCss = `:root {
  --progress-color: var(--accent, #5047E2);
  --title-underline: #E4F222;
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
  --title-underline: #E4F222;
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

  await sql`
    INSERT INTO org_brands (id, org_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'brand_remotely_works',
      ${orgId},
      'remotely',
      'light',
      ${sql.json({
        displayFont: "Roobert",
        bodyFont: "Inter",
        monoFont: "IBM Plex Mono",
        titleUnderline: "#E4F222",
        ground: "#FFFFFF",
        ink: "#191918",
        accent: "#5047E2",
        footerLine: "A Remotely product",
      })},
      ${sql.json({ default: "sarah", stability: "natural", model: "eleven_v3" })},
      ${sql.json({ kind: "try", target: "https://remotely.works" })},
      ${sql.json({ musicOptIn: true, authoredResolution: "1920x1080", deliveryScale: 2 })},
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
        id, org_id, full_name, name, default_branch, is_private, connected,
        pr_videos_enabled, storyboard_auto_update, slack_notifications_enabled
      ) VALUES (
        ${repoId}, ${orgId}, ${repo.full_name}, ${repo.name}, 'main', TRUE, TRUE,
        ${repo.pr_videos_enabled}, ${repo.storyboard_auto_update}, ${repo.slack_notifications_enabled}
      )
      ON CONFLICT (org_id, full_name) DO UPDATE SET
        pr_videos_enabled = EXCLUDED.pr_videos_enabled,
        storyboard_auto_update = EXCLUDED.storyboard_auto_update,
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
  await sql`
    INSERT INTO repo_brands (id, repository_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'rbrand_hindsight',
      ${repoIds.get("hindsight")},
      'hindsight',
      'light',
      ${sql.json({
        ground: "#F6F6F4",
        accent: "#6E56CF",
        success: "#0F7B6C",
        cardRadius: "20px",
        mark: "magnifying-glass-with-eyes",
        lockup: "hindsight by Remotely",
      })},
      ${sql.json({})},
      ${sql.json({ kind: "update", line: "Run hindsight update to get the latest.", target: "hindsight update" })},
      ${sql.json({})},
      ${sql.json(hindsightFiles)}
    )
    ON CONFLICT (repository_id) DO UPDATE SET
      tokens_json = EXCLUDED.tokens_json,
      cta_json = EXCLUDED.cta_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
  `;

  // Repo-specific brand override: CleanTake (inherits Remotely design system, overrides Update CTA)
  await sql`
    INSERT INTO repo_brands (id, repository_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json)
    VALUES (
      'rbrand_cleantake',
      ${repoIds.get("cleantake")},
      'cleantake',
      'light',
      ${sql.json({ lockup: "CleanTake by Remotely" })},
      ${sql.json({})},
      ${sql.json({
        kind: "update",
        line: "Update CleanTake in Claude Code, then restart it.",
        target: "claude plugin marketplace update cleantake\nclaude plugin update cleantake@cleantake",
      })},
      ${sql.json({})},
      ${sql.json([])}
    )
    ON CONFLICT (repository_id) DO UPDATE SET
      tokens_json = EXCLUDED.tokens_json,
      cta_json = EXCLUDED.cta_json,
      updated_at = NOW()
  `;

  // Seed default dev admin user for remotely-works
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
