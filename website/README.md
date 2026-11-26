# CleanTake website

The public product site at **https://cleantake.dev**. The fallback URL is
https://cleantake-website.jan-carbonell.workers.dev.

This is the `@cleantake/website` npm workspace in the CleanTake monorepo. It uses
SvelteKit 3, Svelte 5, TypeScript 6, and the Cloudflare adapter. It has no dependency
on the editor or skill runtimes. The product images are captures of the real local
editor. The website does not host that editor or expose local film projects.

## Install and run

Use Node 22.17 or later. From the repository root:

```sh
npm install --workspace @cleantake/website --include-workspace-root=false
npm run dev:website
```

Open http://127.0.0.1:5173. The existing root `npm run dev` still starts the video
editor on 5292. The website does not change that command.

The root lockfile records the website dependencies alongside the other workspaces.
Do not add a second lockfile inside `website/`.

## Structure

```text
src/routes/+page.svelte       page composition, metadata, and canonical URL
src/routes/+layout.ts         prerenders the site
src/lib/components/           page sections, real editor images, setup picker, and copy control
src/lib/installation.ts       typed agent choices, setup prompts, and native install commands
src/app.css                   design tokens, self-hosted fonts, and shared styles
static/fonts/                 WOFF2 fonts and their SIL Open Font Licenses
_headers                      Cloudflare security headers; the adapter copies this file
vite.config.ts                SvelteKit 3 and adapter configuration
wrangler.jsonc                Worker, static assets, account, and domain route
```

Sections own their component styles. Interactive state uses Svelte runes. The
setup picker adapts one short request to Claude Code, Codex, or Pi: the goal,
repository URL, and included editor. There is no editor opt-in; standard setup installs both. The repository README routes the agent to
`plugin/skills/cleantake-setup/SKILL.md`, which owns discovery, installation,
repair, and readiness checks. Keep procedures and generic agent policy out of
the copied prompt. Copying does not install anything: the user pastes the request
into a local agent and approves setup there. Private access remains explicit in
the UI. Setup does not generate a video or use paid media.

Clippy inside the editor supports Codex or Claude Code, not Pi. The Pi setup
option states this limit and does not install another agent without permission.
The copy control clears stale feedback when the prompt changes, cleans up its
timer, and gives a manual recovery step if clipboard access fails. No API or
model call runs from the website.

SvelteKit 3 config belongs in `vite.config.ts`, not `svelte.config.js`. TypeScript
extends `$app/tsconfig`, and `#lib/*` is declared in `package.json` imports. The
Cloudflare adapter expects `_headers` in the workspace root, not `static/`.

## Design and images

The site follows [`docs/design-system.md`](../docs/design-system.md), the Remotely
Products Design System, and its CleanTake landing: hero, What to make, a dark How
it works, Make it yours, The editor, Questions, and set-up, over a dark footer.
Every section has an uppercase overline, a sentence-case title, and short body
text; card and step titles have no final full stop.

- Grid: 1248px content with 32px side margins (24px on phones); breakpoints at
  991px and 640px. Sections are padded 120px, 96px, then 80px.
- Surfaces alternate white and `#F5F4F1`; cards take the opposite surface and a
  32px radius. How it works is the one dark (`#0C0A08`) block besides the footer.
- Buttons are pills with label only: near-black primary, light secondary, 60px
  in the hero and set-up card, 46px in the nav. Hover dims to 80% opacity.
- `#E4F222` appears only as the underline behind the hero title and the What to
  make and The editor titles. `#8C9A00` marks chip dots.
- The glass nav pill hides on scroll down and returns on scroll up; on phones
  the lockup stacks and a round menu button opens the links.
- The lockup is the two-bar mark, `cleantake`, and “by Remotely”. The footer
  says “A Remotely product” and links Remotely to remotely.works.

Type is self-hosted, as the design system specifies: Roobert SemiBold 600 for
the hero and section titles, Roobert Regular 400 for card and step titles,
Inter 400 for body text, Inter 500 for buttons and labels, and IBM Plex Mono 400
for overlines and code. Remotely holds the Roobert licence. The CleanTake brand
and real editor images stay its own. Colours inside the real screenshots are not
retouched to match the website.

`SandBackdrop.svelte` draws the hero's sand effect with native Canvas 2D, with
no animation library. Three loose clusters labelled footage, b-roll, and takes
move in a shared wave, then gather into the CleanTake mark and wordmark. It sits
beside the subheadline and buttons (below them under 992px). It autoplays in a
loop: 4.8 seconds of motion, a 3-second hold with no redraws, then it restarts.
It has no controls. It stops while off screen or in a hidden tab, and shows the
settled wordmark when the user prefers reduced motion. The product image no longer has an entrance
animation, so the sand is the hero's one moving element.

The canvas paints at up to 30 fps, caps the grain count at 1,400 (800 on narrow
screens) and the pixel ratio at 2, and pauses offscreen or in a hidden tab. Resize
rebuilds the current picture without restarting the sequence. The component
removes its observers, listeners, and animation frame on unmount. Reduced motion
shows the ordered state without starting a frame loop and hides Replay; changing
the preference during playback settles it at once. Reduced motion also disables
smooth scrolling and FAQ expansion. Without JavaScript or Canvas 2D, a static
wordmark remains. The particle area does not cover the headline, body, or actions;
on smaller screens it occupies a reserved band before the product image.

The images show the real editor with a selected title and an example edit ready
to send, plus a real timestamped comment. They use an isolated copy of CleanTake's
own `one-skill-three-harnesses` film, never a customer project. No AI reply was
fabricated and no model call was needed for the captures.

To update the images, capture a 1600 × 1000 CSS-pixel editor viewport at 2× device
scale after fonts and the film have loaded. Keep the full frame for the hero.
For the detail view, crop the right panel at CSS coordinates x=1025, y=20,
width=555, height=330 (multiply by two for the source pixels). Encode 720, 1200,
and 1600 px WebP variants. The existing editor dependency `sharp` can encode them;
it is not a website dependency. Strip image metadata and check the pictures for
private paths or data before publishing. Bump the `v1` image filename suffix when
replacing a capture, and update `RealEditorImage.svelte` and full-size links.

The three use-case cards use 800 × 560 WebP crops of the 1600 px captures, cut at the
10:7 card ratio: `use-case-walkthrough` (x 65, y 78, 930 × 651 of `editor-selected`),
`use-case-changelog` (x 192, y 510, 687 × 481 of `editor-selected`), and `use-case-demo`
(x 26, y 0, 1280 × 896 of `editor-selected-detail`). Recut them when the captures change.

The hero image has high fetch priority; close-ups load lazily, and the feedback
image loads only when selected. Native `srcset` sizes the assets for the screen.
Fonts cache for one year and images for one day. There is no autoplay video,
animation library, or third-party font request.

## Verify

From the repository root:

```sh
npm run check:website
npm run build:website
npm --workspace @cleantake/website run preview
```

The preview serves the built Worker and its assets with Wrangler at
http://127.0.0.1:4173. It does not use the Vite development server.

Check these workflows in a browser:

- Switch between **Ask for an edit** and **Leave a note**; check the close-up and caption.
- Choose each of Claude Code, Codex, and Pi. Copy and inspect the matching prompt.
- Toggle **Include the visual editor** and check that the copied instructions change.
- Switch agents after copying; stale **Copied** feedback must clear.
- Open **Prefer manual setup?** and check the native install and first-video commands.
- Test clipboard denial and confirm that manual copy remains possible.
- Follow the navigation anchors and use the keyboard skip link and radio controls.
- Check the layout at 320 px, 390 px, and desktop widths, plus reduced motion.
- Open the FAQ disclosures and full-size screenshots.
- Check that `/not-a-page` returns 404 and image/font assets load with cache headers.

The fonts are served from this site. There are no third-party font requests or
added analytics. The public page has a canonical URL, sitemap, and robots file.

Cloudflare returned error 1010 to Python's default `urllib` client during live
verification, while Chrome and a browser-fingerprinted fetch returned the site.
Use a real browser to distinguish an edge client filter from an application
failure. Do not weaken the zone's security settings just to satisfy a CLI probe.

## Deploy

Deployment uses **Wrangler**, not the separate `cf` CLI authentication store.
Check the active login without displaying credentials:

```sh
npm --workspace @cleantake/website run cf:whoami
```

If needed, sign in with `npm --workspace @cleantake/website exec -- wrangler login`.
Then deploy from the repository root:

```sh
npm run deploy:website
```

This builds the site and deploys only Worker `cleantake-website` in the account
already used by this repository. It does not modify `cleantake-github-app` or its
bindings. Wrangler telemetry is disabled in this workspace's config.

The config keeps the `workers.dev` URL enabled and adds this route:

```text
cleantake.dev/*  →  cleantake-website
```

Keep the existing apex DNS record proxied through Cloudflare so this route runs.
The first Custom Domain attempt failed with code 100117 because the hostname
already had externally managed DNS records. The Worker route works with those
records and does not require deleting or replacing them. Do not change those
records or replace the route with a Custom Domain without approval.

After deploying, check https://cleantake.dev in a browser and repeat the preview
controls. The fallback URL remains available if DNS propagation affects a client.

Deployment is manual. No GitHub build integration or deployment workflow was added.
