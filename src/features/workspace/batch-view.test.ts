import assert from "node:assert/strict";
import test from "node:test";
import type { QueueItem } from "../../lib/workspace-types.ts";
import { batchRows, toggleVisible, type BatchFilter, type QualityResult } from "./batch-view.ts";

function image(id: string, status: QueueItem["status"] = "done"): QueueItem {
  return {
    id,
    name: `${id}.png`,
    source: new File([], id),
    sourceUrl: "",
    preview: null,
    resultBlob: status === "done" ? new Blob() : null,
    resultUrl: null,
    width: 10,
    height: 10,
    status,
  };
}

test("filename search and natural sorting preserve batch order and stable ties", () => {
  const items = [image("Frame10"), image("other"), image("Frame2"), image("frame2")];
  const names = (sort: "batch" | "asc" | "desc") =>
    batchRows(items, new Map(), "  fRamE ", "all", sort).map(({ item }) => item.id);
  assert.deepEqual(names("asc"), ["Frame2", "frame2", "Frame10"]);
  assert.deepEqual(names("desc"), ["Frame10", "Frame2", "frame2"]);
  assert.deepEqual(names("batch"), ["Frame10", "Frame2", "frame2"]);
  assert.deepEqual(
    items.map((item) => item.id),
    ["Frame10", "other", "Frame2", "frame2"],
  );
});

test("only inspected, clean cutouts are ready while other inspections are pending", () => {
  const items = [
    image("clean"),
    image("pending"),
    image("warned"),
    image("unchecked"),
    image("next", "queued"),
    image("busy", "working"),
    image("bad", "error"),
    { ...image("cancelled", "error"), cancelled: true },
    { ...image("kept"), error: "Reprocessing failed." },
    { ...image("missing"), resultBlob: null },
  ];
  const results = new Map<string, QualityResult>([
    ["clean", 0],
    ["warned", 2],
    ["unchecked", "unavailable"],
    ["kept", 0],
    ["missing", 0],
  ]);
  const ids = (filter: BatchFilter) =>
    batchRows(items, results, "", filter, "batch").map(({ item }) => item.id);
  assert.deepEqual(ids("ready"), ["clean"]);
  assert.deepEqual(ids("attention"), [
    "warned",
    "unchecked",
    "bad",
    "cancelled",
    "kept",
    "missing",
  ]);
  assert.deepEqual(ids("warnings"), ["warned"]);
  assert.deepEqual(ids("failed"), ["bad", "cancelled", "kept", "missing"]);
  assert.deepEqual(ids("checking"), ["pending"]);
  assert.deepEqual(ids("processing"), ["next", "busy"]);
  const first = batchRows(items, results, "", "all", "attention").slice(0, 6);
  assert.deepEqual(
    first.map(({ item }) => item.id),
    ids("attention"),
  );
  assert.equal(
    first.find(({ item }) => item.id === "kept")?.label,
    "Reprocess failed · Previous cutout kept",
  );
  results.set("pending", 0);
  assert.deepEqual(ids("ready"), ["clean", "pending"]);
  assert.deepEqual(ids("checking"), []);
});

test("visible selection completes a partial selection, then removes only matches", () => {
  const selected = ["hidden", "two"];
  const shown = ["one", "two"];
  const all = toggleVisible(selected, shown);
  assert.deepEqual(all, ["hidden", "two", "one"]);
  assert.deepEqual(toggleVisible(all, shown), ["hidden"]);
  assert.deepEqual(toggleVisible(selected, []), selected);
  assert.deepEqual(selected, ["hidden", "two"]);
});
