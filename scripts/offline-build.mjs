import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { inlineScriptHashes, policyFor } from "./csp.mjs";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const types = {
  js: "text/javascript",
  mjs: "text/javascript",
  css: "text/css",
  wasm: "application/wasm",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
  woff2: "font/woff2",
};

/** Pin only emitted client code and the app's own public files. Never crawl the site. */
export async function offlineWorker(dir, pages, staticFiles, headers, strictPolicy) {
  const assets = (await readdir(join(dir, "assets")))
    .filter((name) => /^[\w.-]+\.(?:m?js|css|wasm|woff2)$/.test(name))
    .sort();
  if (!assets.some((name) => name.endsWith(".wasm"))) throw new Error("Missing offline WASM");
  const files = {};
  for (const path of pages) {
    const html = await readFile(join(dir, path, "index.html"));
    for (const [, asset] of html.toString().matchAll(/(?:src|href)="\/assets\/([^"]+)"/g))
      if (!assets.includes(asset)) throw new Error(`Missing offline asset: ${asset}`);
    files[path] = [
      digest(html),
      "text/html; charset=utf-8",
      policyFor(inlineScriptHashes(html.toString())),
    ];
  }
  for (const path of [...staticFiles, ...assets.map((name) => "/assets/" + name)]) {
    const type = types[path.split(".").at(-1)];
    if (!type) throw new Error("Unknown offline file type: " + path);
    files[path] = [digest(await readFile(join(dir, path))), type];
  }
  const worker = await readFile("scripts/offline-worker.js", "utf8");
  const config = JSON.stringify({ files, headers, strictPolicy, assetPolicy: policyFor([]) });
  // A worker change alone also gets a fresh cache. Failed installations cannot damage a live build.
  return `const BUILD = "${digest(config + worker)}";\nconst CONFIG = ${config};\n${worker}`;
}
