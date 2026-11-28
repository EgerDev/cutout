#!/usr/bin/env python3
"""Check the OCI index, precise payload, platform SBOMs and provenance. Optionally boot it."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile

from package import read_json, sha
from verify import install, probe


def check_scope(labels, provenance):
    """MIT is scoped to the application layer and the base label matches the pinned material."""
    if "org.opencontainers.image.licenses" in labels:
        raise ValueError("Image-wide licence label: base-image components keep their own licences")
    if labels.get("io.cutout.application.licenses") != "MIT":
        raise ValueError("Missing application licence label")
    name = labels.get("org.opencontainers.image.base.name", "").removeprefix("docker.io/library/")
    purl = "pkg:docker/" + name.replace(":", "@", 1) + "?"
    materials = [m for m in provenance["buildDefinition"]["resolvedDependencies"] if m.get("uri", "").startswith(purl)]
    if not name or not materials or {"sha256:" + m["digest"]["sha256"] for m in materials} != {
            labels.get("org.opencontainers.image.base.digest")}:
        raise ValueError("Base image labels differ from the provenance material")
    version = labels["org.opencontainers.image.version"]
    if labels.get("io.cutout.base-image-source") != (
            f"cutout-{version}-base-image-source.tar"):
        raise ValueError("Missing base-image source location label")


def validate_image(archive, release):
    with tarfile.open(archive) as tar:
        def blob(desc):
            data = tar.extractfile("blobs/sha256/" + desc["digest"].removeprefix("sha256:")).read()
            if desc["digest"] != "sha256:" + hashlib.sha256(data).hexdigest():
                raise ValueError("OCI blob digest mismatch")
            return data

        descriptor, = json.load(tar.extractfile("index.json"))["manifests"]
        index = json.loads(blob(descriptor))["manifests"]
        payload, = release.glob("*-output.tar.gz")
        bom, = release.glob("*-output-sbom.cdx.json")
        build = read_json(next(release.glob("*-build.json")))
        expected = {c["name"]: c["hashes"][0]["content"] for c in read_json(bom)["components"] if c["type"] == "file"}
        images = {m["platform"]["architecture"]: m for m in index if m["platform"]["os"] == "linux"}
        if set(images) != {"amd64", "arm64"} or len(index) != 4:
            raise ValueError("Expected amd64 and arm64 with one attestation manifest each")
        print("OCI index", descriptor["digest"])
        for arch, image in images.items():
            manifest = json.loads(blob(image))
            config = json.loads(blob(manifest["config"]))
            labels = config["config"]["Labels"]
            if (config["architecture"] != arch or config["config"]["User"] != "node" or
                    labels["org.opencontainers.image.revision"] != build["commit"] or
                    labels["io.cutout.output.sha256"] != sha(payload) or labels["io.cutout.output-sbom.sha256"] != sha(bom)):
                raise ValueError("OCI runtime identity mismatch")
            observed = {}
            with tarfile.open(fileobj=io.BytesIO(blob(manifest["layers"][-1]))) as layer:
                for member in layer:
                    if member.isdir():
                        continue
                    if not member.isfile() or not member.name.startswith("app/.output/"):
                        raise ValueError("Unexpected application layer entry: " + member.name)
                    observed[member.name[4:]] = hashlib.sha256(layer.extractfile(member).read()).hexdigest()
            if expected != observed:
                raise ValueError("OCI application layer differs from output archive")
            attest, = [m for m in index if m.get("annotations", {}).get("vnd.docker.reference.digest") == image["digest"]]
            predicates = {}
            for layer in json.loads(blob(attest))["layers"]:
                record = json.loads(blob(layer))
                if not any(s["digest"].get("sha256") == image["digest"][7:] for s in record["subject"]):
                    raise ValueError("Unexpected attestation subject")
                predicates[record["predicateType"]] = record["predicate"]
            packages = {p["name"] for p in predicates["https://spdx.dev/Document"]["packages"]}
            if not {"alpine-release", "node", "npm", "tslib"}.issubset(packages):
                raise ValueError(f"Incomplete container SBOM for {arch}")
            if not predicates["https://slsa.dev/provenance/v1"]["buildDefinition"]["resolvedDependencies"]:
                raise ValueError("Missing build provenance materials")
            check_scope(labels, predicates["https://slsa.dev/provenance/v1"])
            print(f"linux/{arch} {image['digest']} verified, {len(expected)} app files and {len(packages)} package names")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--run", choices=["amd64", "arm64"], action="append", default=[],
                        help="boot a previously loaded release image for this architecture")
    args = parser.parse_args()
    validate_image(args.archive, args.release)
    if args.run:
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            identity = install(args.release, stage)
            for arch in args.run:
                cid = subprocess.check_output(["docker", "run", "-d", "--pull=never", "--platform", "linux/" + arch,
                    "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--memory=256m",
                    "-p", "127.0.0.1::3000", "cutout-release:sha-" + identity["commit"]], text=True).strip()
                try:
                    mapping = subprocess.check_output(["docker", "port", cid, "3000/tcp"], text=True).strip()
                    probe(int(mapping.rsplit(":", 1)[1]), identity, stage / ".output")
                finally:
                    subprocess.run(["docker", "rm", "-f", cid], check=True)


if __name__ == "__main__":
    main()
