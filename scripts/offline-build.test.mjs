import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { offlineWorker } from "./offline-build.mjs";

test("offline identity covers lazy chunks and decoded assets, excluding maps, transport copies and models", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "cutout-offline-build-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const write = (name, body) => writeFile(join(dir, name), body);
  const build = () => offlineWorker(dir, ["/"], ["/sample.jpg"], {}, "default-src 'none'");
  await mkdir(join(dir, "assets"));
  await write("index.html", '<link rel="stylesheet" href="/assets/shell.css">');
  await write("sample.jpg", "public sample");
  await write("assets/lazy.js", "first release");
  await assert.rejects(build(), /Missing offline WASM/);
  await write("assets/runtime.wasm", "wasm");
  await assert.rejects(build(), /Missing offline asset: shell.css/);
  await write("assets/shell.css", "body {}");
  const original = await build();
  await write("assets/lazy.js.br", "compressed");
  await write("assets/lazy.js.map", "source");
  await write("assets/model.onnx", "weights");
  await write("unlisted.jpg", "private");
  assert.equal(await build(), original);
  await write("assets/lazy.js", "second release");
  assert.notEqual((await build()).split("\n")[0], original.split("\n")[0]);
  await write("assets/lazy.js", "first release");
  assert.equal(await build(), original);
});

test("offline worker ignores foreign and opaque message origins before touching the cache", async () => {
  const listeners = new Map();
  const origin = "https://cutout.example";
  const worker = await readFile("scripts/offline-worker.js", "utf8");
  runInNewContext(worker, {
    BUILD: "test",
    CONFIG: { files: {} },
    self: { location: { origin }, addEventListener: (name, fn) => listeners.set(name, fn) },
  });
  const jobs = [],
    replies = [];
  const send = (origin, data) =>
    listeners.get("message")({
      origin,
      data,
      ports: [{ postMessage: (value) => replies.push(value) }],
      waitUntil: (job) => jobs.push(job),
    });
  for (const other of ["https://cutout.example.invalid", "http://cutout.example", "null", ""]) {
    send(other, "check");
    send(other, "repair");
  }
  assert.equal(jobs.length, 0);
  send(origin, "check");
  await Promise.all(jobs);
  assert.deepEqual(replies, [true]);
});
