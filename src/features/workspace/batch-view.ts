import type { QueueItem } from "@/lib/workspace-types";

// A zero is a completed, clean inspection. No entry means it hasn't finished yet.
export type QualityResult = number | "unavailable";
export type BatchFilter =
  "all" | "ready" | "attention" | "warnings" | "checking" | "processing" | "failed";
export type BatchSort = "batch" | "asc" | "desc" | "attention";

const filenames = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function describe(item: QueueItem, quality: QualityResult | undefined) {
  if (item.status === "queued" || item.status === "working")
    return { status: "processing", label: item.status === "queued" ? "Queued" : "Processing" };
  if (item.status === "error" || !item.resultBlob)
    return { status: "failed", label: item.cancelled ? "Stopped" : item.error || "Failed" };
  if (quality === undefined) return { status: "checking", label: "Checking quality…" };
  if (quality === "unavailable")
    return { status: "unavailable", label: "Quality check unavailable" };
  if (quality > 0)
    return { status: "warnings", label: `${quality} warning${quality === 1 ? "" : "s"}` };
  return { status: "ready", label: item.error ? "Previous cutout kept" : "Ready" };
}

export function batchRows(
  items: readonly QueueItem[],
  quality: ReadonlyMap<string, QualityResult>,
  query: string,
  filter: BatchFilter,
  sort: BatchSort,
) {
  const search = query.trim().toLowerCase();
  const rows = items
    .filter((item) => item.name.toLowerCase().includes(search))
    .map((item) => {
      const { status, label } = describe(item, quality.get(item.id));
      // A failed reprocess keeps the prior cutout available for export.
      const retry = item.status === "error" || Boolean(item.error);
      const attention =
        retry || status === "failed" || status === "warnings" || status === "unavailable";
      const kept = retry && item.status === "done" && item.resultBlob;
      return {
        item,
        status,
        retry,
        attention,
        label: kept
          ? `${item.cancelled ? "Reprocess stopped" : "Reprocess failed"} · ${label}`
          : label,
      };
    })
    .filter((row) => {
      if (filter === "all") return true;
      if (filter === "attention") return row.attention;
      if (filter === "failed") return row.retry || row.status === "failed";
      if (filter === "ready") return row.status === "ready" && !row.attention;
      return row.status === filter;
    });
  if (sort === "attention") rows.sort((a, b) => Number(b.attention) - Number(a.attention));
  if (sort === "asc" || sort === "desc")
    rows.sort((a, b) => filenames.compare(a.item.name, b.item.name) * (sort === "asc" ? 1 : -1));
  return rows;
}

export function toggleVisible(selected: readonly string[], visible: readonly string[]) {
  const next = new Set(selected);
  const deselect = visible.every((id) => next.has(id));
  for (const id of visible) {
    if (deselect) next.delete(id);
    else next.add(id);
  }
  return [...next];
}
