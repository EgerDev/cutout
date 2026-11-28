#!/usr/bin/env python3
"""Package committed HEAD in a clean directory. Used by the release workflow and local rehearsal."""
import argparse
import datetime
import gzip
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = re.compile(
    r"(^|/)(\.git|\.t3|\.codex|\.claude|\.grok|\.omo|\.remember|\.env[^/]*|audit|scratch|"
    r"aim-?500|restricted|datasets|corpus|models)(/|$)|(^|/)audit-[^/]+/|"
    r"(^|/)docs/(roadmaps|superpowers)/|prompt[^/]*\.md$|\.(log|pem|key|onnx|onnx_data|safetensors)$",
    re.I,
)


def read_json(path):
    return json.loads(path.read_text())


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n")


def capture(*args, cwd=ROOT):
    return subprocess.check_output(args, cwd=cwd, text=True).strip()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def entries(directory):
    return sorted(p for p in directory.rglob("*") if not p.is_dir() or p.is_symlink())


def validate(name):
    if Path(name).is_absolute() or ".." in Path(name).parts or PRIVATE.search(name):
        raise ValueError(f"Unexpected distribution path: {name}")


def make_archive(destination, base, paths, epoch):
    files = []
    with destination.open("wb") as raw, gzip.GzipFile(
        filename="", mode="wb", fileobj=raw, mtime=0, compresslevel=9
    ) as zipped, tarfile.open(fileobj=zipped, mode="w|", format=tarfile.PAX_FORMAT) as tar:
        for path in paths:
            name = path.relative_to(base).as_posix()
            validate(name)
            if path.is_symlink() or not path.is_file():
                raise ValueError(f"Unsupported archive member: {name}")
            info = tarfile.TarInfo(name)
            info.size = path.stat().st_size
            info.mode = 0o755 if path.stat().st_mode & 0o111 else 0o644
            info.mtime = epoch
            with path.open("rb") as content:
                tar.addfile(info, content)
            files.append({"type": "file", "name": name, "bom-ref": "file:" + name,
                          "hashes": [{"alg": "SHA-256", "content": sha(path)}]})
    return files


def npm_bom(directory):
    return json.loads(capture("npm", "sbom", "--include=dev", "--include=optional", "--package-lock-only", "--sbom-format", "cyclonedx",
                              cwd=directory))


def inventory(source, bundle, files, date, dest):
    """Keep the npm dependency graph and augment it with vendored libraries and archive bytes."""
    bom = npm_bom(source)
    bom.pop("serialNumber", None)
    meta = bom["metadata"]
    meta["timestamp"] = date
    root = meta["component"]
    root["name"] = "cutout"
    root["type"] = "application"
    models = json.loads(capture("node", "--input-type=module", "-e", """
      import { MODEL_NOTICES } from './src/lib/model-notices.ts';
      console.log(JSON.stringify(MODEL_NOTICES));
    """, cwd=source))
    root["externalReferences"] = [{"type": "website", "url": f"https://huggingface.co/{m['id']}/tree/{m['revision']}",
                                   "comment": m.get("withdrawn", "Downloaded on demand.") + " Publisher license: " + m["licence"]}
                                  for m in models]
    top = root["bom-ref"]
    components = {c["bom-ref"]: c for c in bom["components"]}
    deps = {d["ref"]: set(d.get("dependsOn", [])) for d in bom["dependencies"]}
    codec_dir = source / "public/third-party/source"
    if bundle:
        # The same conservative closure used to generate the distributed package notices.
        closure = json.loads(capture("node", "--input-type=module", "-e", """
          import { productionPackages } from './scripts/third-party-notices.mjs';
          import { readFileSync } from 'node:fs';
          const lock = JSON.parse(readFileSync('package-lock.json'));
          console.log(JSON.stringify(productionPackages(lock).map(path =>
            [path.split('node_modules/').at(-1), lock.packages[path].version])));
        """, cwd=source))
        wanted = {tuple(pair) for pair in closure}
        # Include packages traced into the runtime, even when the upstream framework changes.
        for path in (source / ".output/server/node_modules").rglob("package.json"):
            pkg = read_json(path)
            if "version" in pkg and "name" in pkg:
                wanted.add((pkg["name"], pkg["version"]))
        components = {ref: c for ref, c in components.items() if (c["name"], c["version"]) in wanted}
        missing = wanted - {(c["name"], c["version"]) for c in components.values()}
        if missing:
            raise ValueError(f"Shipped package missing from lock SBOM: {missing}")
        deps[top].add(next(ref for ref, c in components.items() if c["name"] == "nitro"))
        meta["lifecycles"] = [{"phase": "post-build"}]
    else:
        # The corresponding HEIC source has its own locked rebuild toolchain.
        tools = npm_bom(codec_dir / "heic-build-tools")
        tool = tools["metadata"]["component"]
        tool["name"] = "cutout-heic-build-tools"
        components.update({c["bom-ref"]: c for c in [tool] + tools["components"]})
        for d in tools["dependencies"]:
            deps.setdefault(d["ref"], set()).update(d.get("dependsOn", []))
        deps[top].add(tool["bom-ref"])

    vendor = read_json(source / "vendor/heic-to/package.json")
    heic = "vendored:" + vendor["name"]
    components[heic] = {"type": "library", "bom-ref": heic, "name": vendor["name"],
                        "version": vendor["version"], "licenses": [{"license": {"id": vendor["license"]}}]}
    deps[top].add(heic)
    for name in ("libheif", "libde265"):
        archive, = codec_dir.glob(name + "-*.tar.gz")
        version = archive.name[len(name) + 1:-7]
        ref = "vendored:" + name
        components[ref] = {"type": "library", "bom-ref": ref, "name": name, "version": version,
                           "licenses": [{"license": {"id": "LGPL-3.0-or-later"}}]}
        deps.setdefault(heic, set()).add(ref)
    refs = components.keys() | {top}
    bom["dependencies"] = [{"ref": ref, "dependsOn": sorted(children & refs)}
                           for ref, children in sorted(deps.items()) if ref in refs]
    bom["components"] = [components[k] for k in sorted(components)] + files
    write_json(dest, bom)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="new directory outside the checkout")
    args = parser.parse_args()
    dest = args.destination.resolve()
    if dest == ROOT or ROOT in dest.parents or dest.exists():
        parser.error("destination must be a new directory outside the checkout")
    commit = capture("git", "rev-parse", "HEAD")
    epoch = int(capture("git", "show", "-s", "--format=%ct", commit))
    date = datetime.datetime.fromtimestamp(epoch, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    # Start with the exact source that users will receive, including export-ignore handling.
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        source = work / "cutout"
        source.mkdir()
        subprocess.run(["git", "archive", "--format=tar", "-o", str(work / "snapshot.tar"), commit],
                       cwd=ROOT, check=True)
        with tarfile.open(work / "snapshot.tar") as tar:
            for member in tar:
                validate(member.name)
                if not (member.isfile() or member.isdir()):
                    raise ValueError("Unsupported source member: " + member.name)
            tar.extractall(source)
        version = read_json(source / "package.json")["version"]
        if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?", version):
            raise ValueError("Invalid release version")
        # Assemble beside the destination so failure never leaves a partial release.
        dest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=dest.parent) as staging:
            out = Path(staging) / "artifacts"
            out.mkdir()
            prefix = "cutout-" + version
            def artifact(suffix):
                return out / (prefix + "-" + suffix)
            source_files = make_archive(artifact("source.tar.gz"), source, entries(source), epoch)
            build_env = {k: v for k, v in os.environ.items() if not k.startswith(("VITE_", "NITRO_"))}
            build_env.update(GITHUB_SHA=commit, SOURCE_DATE_EPOCH=str(epoch), TZ="UTC",
                             NODE_ENV="production", ONNXRUNTIME_NODE_INSTALL_CUDA="skip")
            for cmd in [
                ["npm", "ci", "--include=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
                ["node", "scripts/patch-dependencies.mjs"],
                ["node", "--test", "scripts/third-party-notices.test.mjs"],
                ["npm", "run", "build"],
            ]:
                subprocess.run(cmd, cwd=source, env=build_env, check=True)
            output = source / ".output"
            ident = read_json(output / "public/version.json")
            if ident != {"commit": commit, "version": version}:
                raise ValueError(f"Unexpected served identity: {ident}")
            for path in entries(source / "public/third-party"):
                if sha(path) != sha(output / path.relative_to(source)):
                    raise ValueError(f"Changed third-party distribution: {path}")
            for name in ("LICENSE", "NOTICE"):
                shutil.copyfile(source / name, output / name)
            info = read_json(output / "nitro.json")
            info["date"] = date
            write_json(output / "nitro.json", info)
            built_files = make_archive(artifact("output.tar.gz"), source, entries(output), epoch)
            inventory(source, False, source_files, date, artifact("sbom.cdx.json"))
            inventory(source, True, built_files, date, artifact("output-sbom.cdx.json"))
            write_json(artifact("build.json"), {
                **ident, "sourceDateEpoch": epoch, "siteUrl": build_env.get("SITE_URL", ""),
                "platform": platform.system(), "architecture": platform.machine(),
                "node": capture("node", "-v"), "npm": capture("npm", "-v"),
                "lockfileSha256": sha(source / "package-lock.json"),
                "subjects": {p.name: sha(p) for p in sorted(out.iterdir())},
            })
            (out / "SHA256SUMS").write_text("".join(f"{sha(p)}  {p.name}\n" for p in sorted(out.iterdir())))
            out.rename(dest)
    print(f"Packaged {commit} in {dest}", flush=True)


if __name__ == "__main__":
    main()
