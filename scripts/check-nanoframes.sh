#!/usr/bin/env bash
set -euo pipefail
upstream=${1:?Pass the path to a Nanoframes checkout containing the pinned revision}
read -r revision < nanoframes.lock
[[ $revision =~ ^[0-9a-f]{40}$ ]]
skill=plugin/skills/cleantake
files=(LICENSE render sheet workspace launch.mjs examples/launches.json examples/observations.json .agents/skills/video-teardown/replicate.md browser/frames.mjs browser/package.json browser/package-lock.json examples/terminal.html examples/terminal/probe.txt examples/terminal/narration.flac)
while IFS= read -r file; do files+=("$file"); done < <(git -C "$upstream" ls-tree -r --name-only "$revision" kits .agents/skills | grep -E '^kits/|\.py$')
for file in "${files[@]}"; do
  vendored=$file
  if [[ $file == LICENSE ]]; then vendored=NANOFRAMES-LICENSE; fi
  if ! git -C "$upstream" show "$revision:$file" | cmp -s - "$skill/$vendored"; then
    printf 'Pinned Nanoframes file differs: %s (%s)\n' "$vendored" "$revision" >&2
    exit 1
  fi
done
printf 'Verified %s bundled files at Nanoframes %s\n' "${#files[@]}" "$revision"
