#!/usr/bin/env bash
# Export the multi-platform release index locally. The publishing workflow copies these bytes.
set -euo pipefail
release=$(cd "${1:?pass artifact directory}" && pwd)
archive=${2:?pass a new absolute OCI tar path}
[[ $archive = /* && ! -e $archive ]]
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Both build instructions and payload come from the checksummed source and output archives.
(cd "$release" && shasum -a 256 -c SHA256SUMS)
tar -xzf "$release"/cutout-*-source.tar.gz -C "$work" Dockerfile
tar -xzf "$release"/cutout-*-output.tar.gz -C "$work"
commit=$(jq -er .commit "$work/.output/public/version.json")
version=$(jq -er .version "$work/.output/public/version.json")
# Bind the image inventory of OS/Node packages to the bundled application inventory.
sbom=$(shasum -a 256 "$release"/cutout-*-output-sbom.cdx.json | cut -c1-64)
payload=$(shasum -a 256 "$release"/cutout-*-output.tar.gz | cut -c1-64)
epoch=$(jq -er .sourceDateEpoch "$release"/cutout-*-build.json)
# The runtime base pin, read from the Dockerfile Dependabot updates. The MIT grant covers only
# the application layer; base-image components keep their own licences, and their source is
# produced alongside the local OCI archive (scripts/release/base_source.py).
base=$(sed -nE 's/^FROM (node:[^@ ]+-alpine)@(sha256:[0-9a-f]{64}) AS runtime$/\1 \2/p' "$work/Dockerfile")
[[ $base =~ ^node:[^\ ]+\ sha256:[0-9a-f]{64}$ ]]
docker buildx build "$work" --platform linux/amd64,linux/arm64 --build-arg APP_STAGE=packaged \
  --build-arg "SOURCE_DATE_EPOCH=$epoch" --provenance=mode=max \
  --sbom=generator=docker/buildkit-syft-scanner:stable-1@sha256:873a7458c3c8ac8e32c7b796c10e1600b07b963d2aa000a72a2d97aaaa2d6315 \
  --label "org.opencontainers.image.source=https://github.com/EgerDev/cutout" \
  --label "org.opencontainers.image.revision=$commit" --label "org.opencontainers.image.version=$version" \
  --label "io.cutout.output.sha256=$payload" --label "io.cutout.output-sbom.sha256=$sbom" \
  --label "org.opencontainers.image.base.name=docker.io/library/${base% *}" \
  --label "org.opencontainers.image.base.digest=${base#* }" --label io.cutout.application.licenses=MIT \
  --label "io.cutout.base-image-source=cutout-$version-base-image-source.tar" \
  --tag "cutout-release:sha-$commit" \
  --output "type=oci,dest=$work/image.tar,rewrite-timestamp=true"
mv "$work/image.tar" "$archive"
