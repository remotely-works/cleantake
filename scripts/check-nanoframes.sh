#!/usr/bin/env bash
set -euo pipefail
upstream=${1:?Pass a Nanoframes checkout containing the pinned revision}
read -r revision < plugin/nanoframes.lock
engine=$(node plugin/nanoframes.mjs)
count=0
while IFS= read -r -d '' entry; do
  file=${entry#*$'\t'}
  mode=${entry%% *}
  if [[ ! -f "$engine/$file" || -L "$engine/$file" ]] || ! git -C "$upstream" show "$revision:$file" | cmp -s - "$engine/$file"; then
    printf 'Installed Nanoframes file differs: %s (%s)\n' "$file" "$revision" >&2
    exit 1
  fi
  if [[ $mode == 100755 && ! -x "$engine/$file" ]]; then
    printf 'Missing executable permission: %s\n' "$file" >&2
    exit 1
  fi
  count=$((count + 1))
done < <(git -C "$upstream" ls-tree -rz "$revision")
[[ $count -gt 0 ]]
printf 'Verified %s installed files at Nanoframes %s\n' "$count" "$revision"
