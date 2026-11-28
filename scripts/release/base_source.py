#!/usr/bin/env python3
"""Collect the corresponding source of the container base image's copyleft packages.

The release image adds Cutout's application layer to an unmodified node:24-alpine base.
That base ships Alpine packages under GPL, LGPL and MPL terms. This script reads each
platform's installed-package database (`/lib/apk/db/installed`), which records the
aports commit every package was built from. It then fetches that commit's build recipe
and patches, plus every upstream tarball named in the recipe's sha512sums. The
recipes come from gitlab.alpinelinux.org and the tarballs from Alpine's distfiles mirror.
Every file is verified against those checksums. The result is one deterministic tar and a JSON manifest.

Input is an OCI archive: the release rehearsal's image.tar or `docker save` output of a
locally built image (Docker Engine 25 or later writes the OCI layout). Packages whose
declared licences are all in PERMISSIVE are listed but not bundled. Anything else,
including an unrecognised licence, is bundled. A recipe or tarball that cannot be found
or verified stops the run.
"""
import argparse
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import re
import tarfile
import time
import urllib.request

PERMISSIVE = {"MIT", "Apache-2.0", "Zlib", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD"}
APORTS = "https://gitlab.alpinelinux.org/alpine/aports"
DISTFILES = "https://distfiles.alpinelinux.org/distfiles"
NODE_LICENSE = "https://raw.githubusercontent.com/nodejs/node/v{}/LICENSE"
INDEX = "application/vnd.oci.image.index.v1+json"
DB = "lib/apk/db/installed"


class Link(str):
    """A symlink to a sibling file inside an aports package directory."""


def fetch(url, cache=None):
    if cache:
        hit = cache / hashlib.sha256(url.encode()).hexdigest()
        if hit.exists():
            return hit.read_bytes()
    data = b""
    for attempt in range(6):
        headers = {"User-Agent": "cutout-release-base-source"}
        if data:
            headers["Range"] = f"bytes={len(data)}-"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=300) as response:
                if response.status != 206:
                    data = b""
                data += response.read()
            break
        except http.client.IncompleteRead as error:
            data += error.partial  # resume a truncated transfer
        except (OSError, http.client.HTTPException):
            pass
        if attempt == 5:
            raise OSError(f"Download failed: {url}")
        time.sleep(2 ** attempt)
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
        (cache / hashlib.sha256(url.encode()).hexdigest()).write_bytes(data)
    return data


def licence_ids(expression):
    return {t for t in re.split(r"[\s()]+", expression) if t and t not in {"AND", "OR", "WITH"}}


def parse_db(text):
    packages = []
    for record in text.strip().split("\n\n"):
        fields = {}
        for line in record.splitlines():
            if len(line) > 2 and line[1] == ":" and line[0] not in fields:
                fields[line[0]] = line[2:]
        packages.append({"name": fields["P"], "version": fields["V"], "origin": fields["o"],
                         "commit": fields["c"], "license": fields["L"]})
    return packages


def read_image(archive):
    """Return {arch: {"packages": [...], "spdx": set|None, "node": str|None, "license": bytes|None}}."""
    platforms = {}
    with tarfile.open(archive) as tar:
        def blob(digest):
            data = tar.extractfile("blobs/sha256/" + digest.removeprefix("sha256:")).read()
            if "sha256:" + hashlib.sha256(data).hexdigest() != digest:
                raise ValueError("OCI blob digest mismatch: " + digest)
            return data

        names = set(tar.getnames())

        def manifests(descriptors):
            for desc in descriptors:
                if "blobs/sha256/" + desc["digest"].removeprefix("sha256:") not in names:
                    continue  # docker save can list platforms it did not export
                body = json.loads(blob(desc["digest"]))
                if desc.get("mediaType") == INDEX or body.get("mediaType") == INDEX:
                    yield from manifests(body["manifests"])
                else:
                    yield desc, body

        found = list(manifests(json.load(tar.extractfile("index.json"))["manifests"]))
        attestations = {d["annotations"]["vnd.docker.reference.digest"]: m for d, m in found
                        if d.get("annotations", {}).get("vnd.docker.reference.type") == "attestation-manifest"}
        for desc, manifest in found:
            if desc.get("annotations", {}).get("vnd.docker.reference.type"):
                continue
            config = json.loads(blob(manifest["config"]["digest"]))
            arch = config["architecture"]
            env = dict(e.split("=", 1) for e in config["config"].get("Env", []))
            db = licence = None
            for layer in manifest["layers"]:
                with tarfile.open(fileobj=io.BytesIO(blob(layer["digest"]))) as files:
                    for member in files:
                        if member.name.lstrip("./") == DB and member.isfile():
                            db = files.extractfile(member).read().decode()
                        elif member.name.lstrip("./") == "usr/local/LICENSE" and member.isfile():
                            licence = files.extractfile(member).read()
            if db is None:
                raise ValueError(f"No {DB} in the linux/{arch} image")
            spdx = None
            attestation = attestations.get(desc["digest"])
            for layer in (attestation or {}).get("layers", []):
                record = json.loads(blob(layer["digest"]))
                if record["predicateType"] == "https://spdx.dev/Document":
                    spdx = {(p["name"], p.get("versionInfo")) for p in record["predicate"]["packages"]
                            if any(r.get("referenceLocator", "").startswith("pkg:apk/")
                                   for r in p.get("externalRefs", []))}
            platforms[arch] = {"packages": parse_db(db), "spdx": spdx,
                               "node": env.get("NODE_VERSION"), "license": licence}
    if not platforms:
        raise ValueError("No image manifests in the archive")
    return platforms


def recipe_files(origin, commit, cache):
    """Return (repository, {relative name: bytes}) for one aports package directory at a commit."""
    for repo in ("main", "community"):
        url = f"{APORTS}/-/archive/{commit}/aports-{commit}.tar.gz?path={repo}/{origin}"
        files = {}
        with tarfile.open(fileobj=io.BytesIO(fetch(url, cache))) as tar:
            for member in tar:
                parts = member.name.split("/")
                if parts[1:3] != [repo, origin] or len(parts) <= 3 or member.isdir():
                    continue
                name = "/".join(parts[3:])
                if member.isfile():
                    files[name] = tar.extractfile(member).read()
                elif member.issym() and re.fullmatch(r"[\w.+-]+", member.linkname):
                    files[name] = Link(member.linkname)
                else:
                    raise ValueError(f"Unexpected aports member for {origin}: {member.name}")
        if "APKBUILD" in files:
            return repo, files
    raise ValueError(f"No APKBUILD for {origin} at aports {commit}")


def recipe_checksums(apkbuild, origin, version):
    pkgver = re.search(r"^pkgver=(\S+)$", apkbuild, re.M)
    pkgrel = re.search(r"^pkgrel=(\d+)$", apkbuild, re.M)
    if not pkgver or not pkgrel or "$" in pkgver[1] or f"{pkgver[1]}-r{pkgrel[1]}" != version:
        raise ValueError(f"APKBUILD for {origin} does not declare version {version}")
    block = re.search(r'^sha512sums="(.*?)"', apkbuild, re.M | re.S)
    if not block:
        raise ValueError(f"APKBUILD for {origin} has no sha512sums")
    sums = {}
    for line in block[1].strip().splitlines():
        digest, name = line.split()
        if not re.fullmatch(r"[0-9a-f]{128}", digest) or "/" in name or name in (".", ".."):
            raise ValueError(f"Unexpected sha512sums line for {origin}: {line}")
        sums[name] = digest
    return sums


def collect(platforms, cache):
    arches = sorted(platforms)
    first = platforms[arches[0]]
    key = lambda p: (p["name"], p["version"], p["origin"], p["commit"], p["license"])
    reference = sorted(map(key, first["packages"]))
    for arch in arches:
        if sorted(map(key, platforms[arch]["packages"])) != reference:
            raise ValueError("Platforms do not install the same Alpine packages")
        spdx = platforms[arch]["spdx"]
        if spdx is not None and spdx != {(p[0], p[1]) for p in reference}:
            raise ValueError(f"linux/{arch} SPDX inventory differs from its apk database")
    release = next((p["version"] for p in first["packages"] if p["name"] == "alpine-release"), None)
    if not release:
        raise ValueError("No alpine-release package")
    branch = "v" + ".".join(release.split(".")[:2])
    origins = {}
    for package in first["packages"]:
        entry = origins.setdefault((package["origin"], package["commit"]), {"packages": [], "bundle": False})
        entry["packages"].append(package)
        entry["bundle"] |= not licence_ids(package["license"]) <= PERMISSIVE
    files = {}
    manifest = []
    for (origin, commit), entry in sorted(origins.items()):
        versions = {p["version"] for p in entry["packages"]}
        if len(versions) != 1:
            raise ValueError(f"Mixed versions from origin {origin}")
        version, = versions
        record = {"origin": origin, "version": version, "aportsCommit": commit,
                  "packages": sorted(p["name"] for p in entry["packages"]),
                  "licenses": sorted({p["license"] for p in entry["packages"]}), "bundled": entry["bundle"]}
        manifest.append(record)
        if not entry["bundle"]:
            continue
        repo, recipe = recipe_files(origin, commit, cache)
        sums = recipe_checksums(recipe["APKBUILD"].decode(), origin, version)
        record["recipe"] = f"{APORTS}/-/tree/{commit}/{repo}/{origin}"
        base = f"aports/{origin}-{version}"
        for name, data in recipe.items():
            files[f"{base}/{name}"] = data
        record["sources"] = []
        for name, digest in sorted(sums.items()):
            if name in recipe:
                data, where = recipe[name], f"{base}/{name}"
                if isinstance(data, Link):
                    raise ValueError(f"Checksummed source {name} for {origin} is a link")
            else:
                url = f"{DISTFILES}/{branch}/{name}"
                data, where = fetch(url, cache), f"distfiles/{name}"
                if where in files and files[where] != data:
                    raise ValueError(f"Conflicting distfile {name}")
                files[where] = data
            if hashlib.sha512(data).hexdigest() != digest:
                raise ValueError(f"sha512 mismatch for {origin} source {name}")
            record["sources"].append({"name": name, "path": where, "sha512": digest})
    return branch, manifest, files


def write_tar(destination, files, epoch):
    with destination.open("wb") as raw, tarfile.open(fileobj=raw, mode="w|", format=tarfile.PAX_FORMAT) as tar:
        for name in sorted(files):
            info = tarfile.TarInfo(name)
            info.mtime, info.mode, info.uid, info.gid, info.uname, info.gname = epoch, 0o644, 0, 0, "", ""
            if isinstance(files[name], Link):
                info.type, info.linkname, info.mode = tarfile.SYMTYPE, files[name], 0o777
                tar.addfile(info)
            else:
                info.size = len(files[name])
                tar.addfile(info, io.BytesIO(files[name]))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("archive", type=Path, help="OCI archive (release image.tar or docker save output)")
    parser.add_argument("outdir", type=Path, help="new directory for the bundle and its manifest")
    parser.add_argument("--name", default="cutout-base-image-source", help="file name stem")
    parser.add_argument("--epoch", type=int, default=int(os.environ.get("SOURCE_DATE_EPOCH", "0")))
    parser.add_argument("--cache", type=Path, help="reuse downloads (still verified by sha512)")
    parser.add_argument("--platform", action="append", default=[], help="architecture that must be present")
    args = parser.parse_args()
    platforms = read_image(args.archive)
    if args.platform and set(args.platform) != set(platforms):
        raise ValueError(f"Expected platforms {sorted(args.platform)}, found {sorted(platforms)}")
    branch, packages, files = collect(platforms, args.cache)
    nodes = {p["node"] for p in platforms.values()}
    if len(nodes) != 1 or None in nodes:
        raise ValueError("Platforms do not report one NODE_VERSION")
    node, = nodes
    texts = {p["license"] for p in platforms.values() if p["license"]}
    if len(texts) > 1:
        raise ValueError("Platforms carry different Node.js LICENSE files")
    files["node/LICENSE"] = texts.pop() if texts else fetch(NODE_LICENSE.format(node), args.cache)
    manifest = {
        "alpineBranch": branch,
        "platforms": {arch: {"nodeLicenseInImage": p["license"] is not None} for arch, p in sorted(platforms.items())},
        "alpinePackages": packages,
        "node": {"version": node, "license": "node/LICENSE",
                 "source": f"https://nodejs.org/dist/v{node}/node-v{node}.tar.xz",
                 "note": "MIT. The LICENSE lists permissive terms for the bundled runtime components, so "
                         "no source is bundled. Its GPL entries cover ICU build scripts, not the binary."},
        "notBundledWhenEveryLicenseIn": sorted(PERMISSIVE),
    }
    files["MANIFEST.json"] = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
    args.outdir.mkdir()
    write_tar(args.outdir / f"{args.name}.tar", files, args.epoch)
    (args.outdir / f"{args.name}.json").write_bytes(files["MANIFEST.json"])
    bundled = [p["origin"] for p in packages if p["bundled"]]
    print(f"Alpine {branch}: {len(packages)} origins, source bundled for {', '.join(bundled)}; Node.js {node}")


if __name__ == "__main__":
    main()
