# CleanTake

This public repository contains the MIT plugin, local rendering tools and a single-team server. Keep hosted infrastructure, credentials, customer data and commercial fonts out of this tree. Use fictional examples and keep film output outside the checkout.

Read [the design system](docs/design-system.md) for product visuals and [the server guide](server/README.md) for self-hosting. The server uses Python 3.10+ and listens on `127.0.0.1:8787`. Use the example brand and the real CLI to check it. Never call a paid provider for automated checks.

`plugin/manifest.json` owns the package version. Edit [the skill](plugin/skills/cleantake/SKILL.md) when changing what the video agent sees. `plugin/nanoframes.lock` pins the rendering engine. Run `npm ci`, `npm run build:plugins`, `npm run check:plugins`, `claude plugin validate . --strict`, `claude plugin validate plugin --strict`, `npm run test:standalone` and `npm run test:cloud`. The standalone test requires FFmpeg and ffprobe. Never include installed dependencies in an export. Preserve upstream licenses and font notices.
