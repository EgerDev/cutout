# Release verification

Run this on the integrated commit before requesting publication. Keep the evidence directory, commit ID and tool versions together. The release tag workflow runs the same dry run after CI.

## Isolated local rehearsal

Use Node 24, npm with `npm sbom`, Python 3.9+, Git, Bash, jq, shasum, and Docker Buildx with OCI export and Linux amd64/arm64 execution. Docker Desktop's containerd image store supports multi-platform loading. Classic Docker needs skopeo and binfmt for the other architecture. The build fetches locked npm packages, pinned base images and the scanner. Choose the same public `SITE_URL` as the release workflow, or leave it unset for a build with relative links.

```sh
set -eu
git rev-parse HEAD
evidence=$(mktemp -d)
bash scripts/release/dry-run.sh "$evidence/candidate" >"$evidence/dry-run.log" 2>&1
cat "$evidence/candidate/release/SHA256SUMS"
tar -xOf "$evidence/candidate/image.tar" index.json | jq -r '.manifests[0].digest'
```

Pass a previously verified artifact directory as the second argument to rehearse a fresh install, update and rollback on one loopback port. It must have a different commit or version.

```sh
bash scripts/release/dry-run.sh "$evidence/rollback" /absolute/path/to/previous/release
```

The script snapshots committed HEAD into temporary directories, builds twice from the distributable source, compares checksums, installs the prebuilt server in an empty directory and checks its served identity, shell, security headers, notices and corresponding-source download. It builds the image from the exact prebuilt archive and runs each platform read-only with a 256 MB limit. It removes its test containers and retains an OCI archive and a local `cutout-release:sha-<commit>` image tag. To run the archive checks on a host without Docker:

```sh
python3 scripts/release/package.py "$evidence/archive"
python3 -B scripts/release/verify.py "$evidence/archive"
```

## Inspect the evidence

- Read `notes.md` beside the release directory. It is extracted from the version section of the checksummed source archive and is the input to the GitHub release notes.
- Compare `SHA256SUMS` between both runs. Source and output archives normalize order, ownership, permissions, timestamps and gzip metadata. Generated HTML, security.txt, asset metadata and Nitro metadata use the commit time. The comparison covers one OS, architecture, Node/npm toolchain and build origin. BuildKit attestations carry their own generation metadata.
- Review the source archive file list (`tar -tzf`). The archive is the export-filtered Git tree, including lockfiles, tests, patches, licenses and rebuild inputs. Check new paths or assets for redistribution rights. Internal work logs, prompts, dataset trees, weights, environment files and key material belong outside the distribution.
- `*-sbom.cdx.json` lists the application and HEIC rebuild lock graphs, vendored codecs, model revision references and every source file's SHA-256. `*-output-sbom.cdx.json` inventories every prebuilt file, conservatively includes the production/Nitro dependency closure and checks installed traced package versions. Bundlers can inline dependency code. A file-to-library mapping for each minified instruction is outside the scope of the inventory.
- Read `base-source/cutout-<version>-base-image-source.json`. It lists every Alpine origin in the image, the aports commit and declared licences, and which sources were bundled. Check that every non-permissive origin is bundled, and review any new licence or origin after a base-image bump. The image labels scope MIT to the application layer. They also name the base digest and the local source-bundle filename. The bundle needs network access to gitlab.alpinelinux.org and distfiles.alpinelinux.org.
- Inspect each OCI platform's SPDX and SLSA attestations. The image verifier checks both manifest subjects, installed Alpine/Node packages, the output archive and SBOM digest labels, and every file in the application layer. `*-build.json` records the commit, toolchain, origin, lockfile digest and archive/SBOM subjects. The local run produces unsigned evidence. The tag workflow obtains GitHub OIDC attestations for the downloadable archive artifacts. It has no registry login or package-write permission.
- Check the version and changelog against the intended release, the evidence from actual browsers and devices, and the model/asset license decisions. Run the staging deployment and rollback steps in [DEPLOYMENT.md](../../DEPLOYMENT.md) with the deployment's intended configuration. Record the serving commit, artifact digest, public HTTPS/headers, and certificate checks.

## Verify a published release

After authorized publication, download all assets into a new directory and verify the signed checksum manifest under the expected tag and workflow.

```sh
gh attestation verify SHA256SUMS --repo EgerDev/cutout --source-ref "refs/tags/v$version" \
  --signer-workflow EgerDev/cutout/.github/workflows/release.yml
shasum -a 256 -c SHA256SUMS
```

Public OCI distribution is held pending the base-image licence and notice review. Retain the local OCI archive and matching base-source directory together for review.

Retain the last verified image digest or archive and its deployment settings until the new deployment passes its public checks.
