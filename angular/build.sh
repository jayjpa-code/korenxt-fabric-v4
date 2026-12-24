#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 || ( $1 != original && $1 != themed ) ]]; then
  printf 'Usage: bash angular/build.sh <original|themed> <empty output directory>\n' >&2
  exit 2
fi

variant=$1
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
output=$2
lock="$here/upstream.lock.json"
lock_value() {
  node -p 'process.argv[2].split(".").reduce((value, key) => value[key], require(process.argv[1]))' "$lock" "$1"
}
file_sha256() {
  node --input-type=module -e '
    import { createHash } from "node:crypto";
    import { readFileSync } from "node:fs";
    console.log(createHash("sha256").update(readFileSync(process.argv[1])).digest("hex"));
  ' "$1"
}

node_version=$(node -p 'process.versions.node')
npm_version=$(npm --version)
if [[ $node_version != "$(lock_value toolchain.node)" || $npm_version != "$(lock_value toolchain.npm)" ]]; then
  printf 'Use Node %s with npm %s (found Node %s and npm %s).\n' \
    "$(lock_value toolchain.node)" "$(lock_value toolchain.npm)" "$node_version" "$npm_version" >&2
  exit 1
fi

mkdir -p -- "$output"
output=$(cd -- "$output" && pwd)
if [[ -n $(find "$output" -mindepth 1 -maxdepth 1 -print -quit) ]]; then
  printf 'Output directory must be empty.\n' >&2
  exit 1
fi

scratch=$(mktemp -d "${TMPDIR:-/tmp}/korenxt-angular.XXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
source_dir="$scratch/source"
result="$scratch/result"
git clone --quiet --depth 1 --branch "$(lock_value upstream.tag)" \
  "$(lock_value upstream.repository)" "$source_dir"
if [[ $(git -C "$source_dir" rev-parse HEAD) != "$(lock_value upstream.commit)" ||
      $(file_sha256 "$source_dir/package-lock.json") != "$(lock_value upstream.packageLockSha256)" ]]; then
  printf 'The OpenMF release commit or npm lock differs from upstream.lock.json.\n' >&2
  exit 1
fi

if [[ $variant == themed ]]; then
  git -C "$source_dir" apply --check --whitespace=error "$here/overlay/presentation.patch"
  git -C "$source_dir" apply --whitespace=error "$here/overlay/presentation.patch"
  cp -R "$here/overlay/assets/korenxt" "$source_dir/src/assets/"
fi

(
  cd -- "$source_dir"
  export CI=true HUSKY=0 CYPRESS_INSTALL_BINARY=0 PUPPETEER_SKIP_DOWNLOAD=true NG_CLI_ANALYTICS=false
  export NG_BUILD_MAX_WORKERS="${NG_BUILD_MAX_WORKERS:-2}"
  npm ci --no-audit --no-fund
  npm run build -- --output-path="$result"
)
if [[ $(file_sha256 "$source_dir/package-lock.json") != "$(lock_value upstream.packageLockSha256)" ]]; then
  printf 'The frozen npm lock changed during the build.\n' >&2
  exit 1
fi

mkdir -p "$result/browser/licenses"
cp "$source_dir/LICENSE" "$result/browser/licenses/OpenMF-MPL-2.0.txt"
cp "$result/3rdpartylicenses.txt" "$result/browser/licenses/"
if [[ $variant == themed ]]; then
  cp "$here/overlay/LICENSE-MPL-2.0" "$result/browser/licenses/Theme-MPL-2.0.txt"
fi

node "$here/provenance.mjs" "$variant" "$result" "$npm_version"
cp -R "$result/." "$output/"
