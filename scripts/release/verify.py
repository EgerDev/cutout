#!/usr/bin/env python3
"""Verify a release and start its production entry point from a fresh installation."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import tarfile
import tempfile
import time
import urllib.error
import urllib.request

from package import read_json, sha, validate


def install(release, stage):
    metadata, = release.glob("*-build.json")
    build = read_json(metadata)
    prefix = "cutout-" + build["version"]
    expected = {prefix + suffix for suffix in ("-build.json", "-output.tar.gz", "-source.tar.gz",
                                                "-output-sbom.cdx.json", "-sbom.cdx.json")}
    sums = (release / "SHA256SUMS").read_text().splitlines()
    if set(sums) != {f"{sha(release / name)}  {name}" for name in expected}:
        raise ValueError("Release checksum mismatch")
    if build["subjects"] != {name: sha(release / name) for name in expected - {metadata.name}}:
        raise ValueError("Build subject mismatch")
    for archive, sbom in [("source", "sbom"), ("output", "output-sbom")]:
        inventory = read_json(release / (prefix + "-" + sbom + ".cdx.json"))
        hashes = {c["name"]: c["hashes"][0]["content"] for c in inventory["components"] if c["type"] == "file"}
        with tarfile.open(release / f"{prefix}-{archive}.tar.gz") as tar:
            for member in tar:
                validate(member.name)
                if not member.isfile() or (archive == "output" and not member.name.startswith(".output/")):
                    raise ValueError("Unexpected archive member: " + member.name)
                content = tar.extractfile(member).read()
                if hashlib.sha256(content).hexdigest() != hashes.pop(member.name):
                    raise ValueError("SBOM file hash mismatch: " + member.name)
                if archive == "output":
                    path = stage / member.name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(content)
                    path.chmod(member.mode & 0o755)
        if hashes:
            raise ValueError(f"{archive} inventory contains unpackaged paths")
    return {"version": build["version"], "commit": build["commit"]}


def probe(port, identity, payload):
    origin = f"http://127.0.0.1:{port}"
    for attempt in range(100):
        try:
            with urllib.request.urlopen(origin + "/healthz", timeout=2) as response:
                if response.read().strip() != b"ok":
                    raise ValueError("Health response mismatch")
            break
        except (OSError, urllib.error.URLError):
            if attempt == 99:
                raise
            time.sleep(0.15)
    with urllib.request.urlopen(origin + "/version.json") as response:
        if json.load(response) != identity:
            raise ValueError("Running build identity mismatch")
    with urllib.request.urlopen(origin) as response:
        if (response.headers.get("Cross-Origin-Opener-Policy") != "same-origin" or
                response.headers.get("Cross-Origin-Embedder-Policy") != "require-corp" or
                not response.headers.get("Content-Security-Policy") or b"</html>" not in response.read()):
            raise ValueError("Production shell or headers mismatch")
    for path in ("third-party/THIRD_PARTY_NOTICES.txt", "third-party/source/libheif-1.23.5.tar.gz"):
        with urllib.request.urlopen(origin + "/" + path) as response:
            if response.read() != (payload / "public" / path).read_bytes():
                raise ValueError("Published notice/source bytes differ: " + path)
    print(f"Production probe passed on port {port}: {identity}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("--previous", type=Path, help="install, replace and restore a different verified build")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        releases = [args.release] if not args.previous else [args.previous, args.release]
        stages = []
        for i, release in enumerate(releases):
            stage = base / str(i)
            stages.append((stage, install(release, stage)))
        if args.previous:
            if stages[0][1] == stages[1][1]:
                raise ValueError("Rollback rehearsal requires two distinct build identities")
            stages.append(stages[0])
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        for stage, identity in stages:
            link = base / "next"
            link.symlink_to(stage / ".output", target_is_directory=True)
            link.replace(base / ".output")
            proc = subprocess.Popen(["node", ".output/server/index.mjs"], cwd=base,
                                    env={**os.environ, "NODE_ENV": "production", "HOST": "127.0.0.1", "PORT": str(port)})
            try:
                probe(port, identity, base / ".output")
            finally:
                proc.terminate()
                proc.wait(timeout=10)


if __name__ == "__main__":
    main()
