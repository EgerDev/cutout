#!/usr/bin/env bash
# Build, compare, verify and run both platforms locally. All evidence goes outside the checkout.
set -euo pipefail
run=${1:?pass a new absolute evidence directory outside the checkout}
[[ $run = /* && ! -e $run ]]
here=$(cd "$(dirname "$0")" && pwd)
mkdir "$run"
python3 -B -m unittest discover -s "$here" -p 'test_*.py'
python3 "$here/package.py" "$run/release"
python3 "$here/package.py" "$run/repeat"
cmp "$run/release/SHA256SUMS" "$run/repeat/SHA256SUMS"
version=$(jq -er .version "$run"/release/*-build.json)
tar -xOzf "$run/release/cutout-$version-source.tar.gz" CHANGELOG.md |
  awk -v v="$version" 'index($0, "## [" v "]") == 1 { on = 1; next } /^## \[/ { on = 0 } on' > "$run/notes.md"
grep -q '[^[:space:]]' "$run/notes.md"
if [[ $# -eq 2 ]]; then
  python3 -B "$here/verify.py" "$run/release" --previous "$2"
else
  python3 -B "$here/verify.py" "$run/release"
fi
bash "$here/image.sh" "$run/release" "$run/image.tar"
commit=$(jq -er .commit "$run"/release/*-build.json)
# Corresponding source for the base image's copyleft packages, retained beside the local image.
python3 -B "$here/base_source.py" "$run/image.tar" "$run/base-source" --name "cutout-$version-base-image-source" \
  --epoch "$(jq -er .sourceDateEpoch "$run"/release/*-build.json)" --platform amd64 --platform arm64
if command -v skopeo >/dev/null; then
  # Classic Docker stores only one platform per tag. Import and boot them one at a time.
  for arch in amd64 arm64; do
    skopeo --override-os linux --override-arch "$arch" copy "oci-archive:$run/image.tar" "docker-daemon:cutout-release:sha-$commit"
    python3 -B "$here/verify_image.py" "$run/release" "$run/image.tar" --run "$arch"
  done
else
  docker load -i "$run/image.tar"
  python3 -B "$here/verify_image.py" "$run/release" "$run/image.tar" --run amd64 --run arm64
fi
