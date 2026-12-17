#!/usr/bin/env bash
# Use the same immutable typed catalog as the Nix build.
set -euo pipefail
revision=$(node -p "require('./nix/model-catalog.json').revision")
[[ "$revision" =~ ^sha256-[0-9a-f]{64}$ ]]
catalog=$(mktemp)
trap 'rm -f "$catalog"' EXIT
curl --fail --silent --show-error --location --retry 3 --max-time 90 \
  "https://pi.dev/api/models/revisions/${revision}?types=chat,image,classifier" -o "$catalog"
printf '%s  %s\n' "${revision#sha256-}" "$catalog" | sha256sum --check
node packages/ai/scripts/hydrate-model-catalog.ts "$catalog"
