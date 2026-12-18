import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace, type WorkspaceState } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import { defaults, PRESETS, type Preset, type EditSettings } from "@/lib/editor/model";
import { downloadBlob } from "@/lib/files";
import { formatLabel, type ExportFormat } from "@/lib/formats";
import {
  batchRows,
  toggleVisible,
  type BatchFilter,
  type BatchSort,
  type QualityResult,
} from "./batch-view";
import "./batch-manager.css";
import { EditorDialog } from "./editor-dialog";
import { markSaved } from "./use-unsaved-guard";

type QualityInput = {
  result: Blob;
  source: File;
  settings: EditSettings;
  format: ExportFormat;
  width: number;
  height: number;
};
type QualityEntry = {
  input: QualityInput;
  status: "pending" | "checking" | "done";
  outcome?: QualityResult;
};

function sameQualityInput(a: QualityInput, b: QualityInput) {
  return (
    a.result === b.result &&
    a.source === b.source &&
    a.settings === b.settings &&
    a.format === b.format &&
    a.width === b.width &&
    a.height === b.height
  );
}

function exportSnapshots(
  state: WorkspaceState,
  selected: readonly string[],
  onlySelected: boolean,
) {
  return state.items.flatMap((item) =>
    item.resultBlob && item.status === "done" && (!onlySelected || selected.includes(item.id))
      ? [
          {
            id: item.id,
            name: item.name,
            result: item.resultBlob,
            source: item.source,
            settings: state.settings[item.id] ?? defaults,
          },
        ]
      : [],
  );
}

export function BatchManager({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const items = useWorkspace((s) => s.items),
    selected = useWorkspace((s) => s.selectedIds),
    activeId = useWorkspace((s) => s.activeId);
  const format = useWorkspace((s) => activeSettings(s).exportFormat);
  const [progress, setProgress] = useState<string | null>(null),
    [message, setMessage] = useState("");
  const [skipWarned, setSkipWarned] = useState(false);
  const [quality, setQuality] = useState<ReadonlyMap<string, QualityResult>>(new Map());
  const [qualityRetry, setQualityRetry] = useState(0);
  const [preset, setPreset] = useState<Preset>("product");
  const excluded = useWorkspace((s) => s.excludedIds);
  const abort = useRef<AbortController | null>(null);
  const qualityWork = useRef({
    entries: new Map<string, QualityEntry>(),
    running: false,
    retry: 0,
    wake: null as (() => void) | null,
  });
  useEffect(() => {
    const work = qualityWork.current;
    return () => {
      abort.current?.abort();
      work.entries.clear();
      work.wake = null;
    };
  }, []);
  useEffect(() => {
    const work = qualityWork.current;
    if (!open) {
      work.entries.clear();
      setQuality(new Map());
      return;
    }
    let live = true;
    let checking: AbortController | undefined;
    let retryErrors = work.retry !== qualityRetry;
    work.retry = qualityRetry;
    const publish = () => {
      if (!live) return;
      const results = new Map<string, QualityResult>();
      for (const [id, entry] of work.entries) {
        if (entry.status === "done" && entry.outcome !== undefined) results.set(id, entry.outcome);
      }
      setQuality(results);
    };
    const pump = () => {
      if (!live || work.running) return;
      const entry = [...work.entries.values()].find((entry) => entry.status === "pending");
      if (!entry) return;
      work.running = true;
      entry.status = "checking";
      const { result, source, settings, format, width, height } = entry.input;
      const controller = new AbortController();
      checking = controller;
      void import("@/lib/editor/quality-live")
        .then(({ inspectEditedQuality }) =>
          inspectEditedQuality(
            result,
            source,
            settings.exportFormat === format ? settings : { ...settings, exportFormat: format },
            width,
            height,
            controller.signal,
          ),
        )
        .then((issues) => {
          entry.outcome = issues.length;
        })
        .catch(() => {
          if (!controller.signal.aborted) entry.outcome = "unavailable";
        })
        .finally(() => {
          entry.status = controller.signal.aborted ? "pending" : "done";
          work.running = false;
          publish();
          // Closing/reopening or retrying joins the one in-flight inspection. An
          // obsolete entry may finish, but only the current map can publish it.
          work.wake?.();
        });
    };
    const sync = () => {
      const state = useWorkspace.getState();
      const next = new Map<string, QualityEntry>();
      const format = activeSettings(state).exportFormat;
      for (const item of state.items) {
        if (!item.resultBlob || item.status !== "done") continue;
        const input = {
          result: item.resultBlob,
          source: item.source,
          settings: state.settings[item.id] ?? defaults,
          format,
          width: item.width,
          height: item.height,
        };
        const previous = work.entries.get(item.id);
        next.set(
          item.id,
          previous &&
            sameQualityInput(previous.input, input) &&
            !(retryErrors && previous.outcome === "unavailable")
            ? previous
            : { input, status: "pending" },
        );
      }
      for (const [id, entry] of work.entries) {
        if (entry.status === "checking" && next.get(id) !== entry) checking?.abort();
      }
      retryErrors = false;
      work.entries = next;
      publish();
      pump();
    };
    work.wake = () => {
      publish();
      pump();
    };
    const unsubscribe = useWorkspace.subscribe((state, previous) => {
      if (
        state.items !== previous.items ||
        state.settings !== previous.settings ||
        activeSettings(state).exportFormat !== activeSettings(previous).exportFormat
      )
        sync();
    });
    sync();
    return () => {
      live = false;
      checking?.abort();
      work.wake = null;
      unsubscribe();
    };
  }, [open, qualityRetry]);
  const readyItems = items.filter((item) => item.status === "done" && item.resultBlob);
  const qualityBusy = readyItems.some((item) => !quality.has(item.id));
  const download = async (onlySelected: boolean) => {
    if (abort.current) return;
    if (skipWarned && qualityBusy) {
      setMessage("Quality checks are still running. Wait before exporting a filtered ZIP.");
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setMessage("");
    setProgress("Preparing ZIP…");
    const state = useWorkspace.getState();
    const candidates = exportSnapshots(state, selected, onlySelected).filter(
      (item) => !state.excludedIds.includes(item.id),
    );
    const omitted = new Set(candidates.filter((item) => skipWarned && quality.get(item.id) !== 0));
    const snapshots = candidates.filter((item) => !omitted.has(item));
    try {
      const { createArchive } = await import("@/lib/editor/archive");
      const blob = await createArchive(
        snapshots,
        format,
        controller.signal,
        (done, total) => setProgress(`Exporting ${done} of ${total}…`),
        skipWarned ? (index) => omitted.add(snapshots[index]!) : undefined,
      );
      controller.signal.throwIfAborted();
      const included = snapshots.filter((item) => !omitted.has(item));
      if (included.length && !downloadBlob(blob, "cutout-images.zip"))
        throw new Error("Download could not start. Please try again.");
      for (const item of included) markSaved(item.result, item.settings);
      const summary = included.length
        ? `Downloaded ${included.length} images as ${formatLabel(format)}.`
        : "No images qualified for the ZIP.";
      setMessage(
        omitted.size
          ? `${summary} Skipped: ${Array.from(omitted, (item) => item.name).join(", ")}.`
          : summary,
      );
    } catch (error) {
      setMessage(
        controller.signal.aborted
          ? "ZIP export cancelled."
          : error instanceof Error
            ? error.message
            : "ZIP export failed.",
      );
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };
  const sheet = async (kind: "contact" | "sprite", onlySelected: boolean) => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setMessage("");
    setProgress(kind === "contact" ? "Rendering contact sheet…" : "Rendering sprite sheet…");
    const state = useWorkspace.getState();
    const snapshots = exportSnapshots(state, selected, onlySelected);
    try {
      const { renderSheet, spriteArchive } = await import("@/lib/editor/sheet");
      const cell = kind === "contact" ? 320 : 256;
      const rendered = await renderSheet(snapshots, {
        kind,
        cell,
        signal: controller.signal,
        onProgress: (done, total) => setProgress(`Rendering ${done} of ${total}…`),
      });
      controller.signal.throwIfAborted();
      const ok =
        kind === "contact" || !rendered.atlas
          ? downloadBlob(rendered.blob, "contact-sheet.png")
          : downloadBlob(
              spriteArchive(new Uint8Array(await rendered.blob.arrayBuffer()), rendered.atlas, {
                width: rendered.width,
                height: rendered.height,
              }),
              "sprites.zip",
            );
      if (!ok) throw new Error("Download could not start. Please try again.");
      setMessage(
        kind === "contact"
          ? `Contact sheet: ${snapshots.length} images, ${rendered.width} × ${rendered.height} px.`
          : `Sprite sheet: ${snapshots.length} frames with a JSON atlas, ${rendered.width} × ${rendered.height} px.`,
      );
    } catch (error) {
      setMessage(
        controller.signal.aborted
          ? "Sheet export cancelled."
          : error instanceof Error
            ? error.message
            : "Sheet export failed.",
      );
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };
  const ready = readyItems.length,
    selectedReady = readyItems.some((item) => selected.includes(item.id));
  const zipItems = readyItems.filter(
    (item) => !excluded.includes(item.id) && !(skipWarned && quality.get(item.id) !== 0),
  );
  const selectedZipCount = zipItems.filter((item) => selected.includes(item.id)).length;
  const zipBusy = Boolean(progress) || (skipWarned && qualityBusy);
  return (
    <EditorDialog
      open={open}
      onOpenChange={(value) => {
        if (!value) abort.current?.abort();
        onOpenChange(value);
      }}
      title="Batch images"
      description="Edits apply to all selected images, including hidden ones."
    >
      <BatchList quality={quality} checking={qualityBusy} />
      {Array.from(quality.values()).includes("unavailable") ? (
        <div className="editor-actions">
          <p role="alert" className="text-xs text-muted">
            Some quality checks failed. ZIPs that skip warnings also skip these images.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setQualityRetry((value) => value + 1)}
          >
            Retry batch quality checks
          </Button>
        </div>
      ) : null}
      <h3 className="batch-heading">Edit selection</h3>
      <div className="editor-actions">
        <Button
          variant="secondary"
          disabled={!selected.some((id) => id !== activeId) || Boolean(progress)}
          onClick={() => {
            useWorkspace.getState().applySelected();
            setMessage(
              "Applied settings. Each image keeps its own brush strokes. Undo reverses this batch edit.",
            );
          }}
        >
          Apply settings to selected
        </Button>
        <Button
          variant="secondary"
          disabled={!selected.some((id) => id !== activeId) || Boolean(progress)}
          onClick={() => {
            useWorkspace.getState().matchFraming();
            setMessage("Matched framing on the selection. Undo reverses this batch edit.");
          }}
        >
          Match framing
        </Button>
      </div>
      <p className="text-xs text-muted">
        Copy the active image’s background, edges, framing, shadow and export settings. Brush
        strokes and keep/remove marks stay with each image.
      </p>
      <div className="editor-actions batch-preset">
        <label className="edit-label" style={{ flex: "1 1 12rem", margin: 0 }}>
          Preset for selected
          <select
            aria-label="Preset for selected"
            value={preset}
            onChange={(e) => setPreset(e.target.value as Preset)}
          >
            {PRESETS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="secondary"
          disabled={!selected.length || Boolean(progress)}
          onClick={() => {
            useWorkspace.getState().applyPresetSelected(preset);
            setMessage(
              `Applied the ${PRESETS.find((p) => p.value === preset)?.label ?? preset} preset to ${selected.length} image${selected.length === 1 ? "" : "s"}: same canvas, subject centred with padding. Undo reverses it.`,
            );
          }}
        >
          Apply preset
        </Button>
      </div>
      <h3 className="batch-heading">ZIP export</h3>
      <p className="text-xs text-muted">
        Both ZIPs include hidden images. Download all uses every finished cutout. Selected ZIP uses
        only your selection. Both keep batch order and respect Skip ZIP.
      </p>
      <label className="edit-check">
        <input
          type="checkbox"
          checked={skipWarned}
          onChange={(e) => setSkipWarned(e.target.checked)}
        />
        Skip images with quality warnings in ZIP
      </label>
      <div className="editor-actions">
        <Button
          variant="primary"
          disabled={!zipItems.length || zipBusy}
          onClick={() => void download(false)}
        >
          Download all ZIP
        </Button>
        <Button
          variant="secondary"
          disabled={!selectedZipCount || zipBusy}
          onClick={() => void download(true)}
        >
          Selected ZIP
        </Button>
      </div>
      <p className="text-xs text-muted">
        {skipWarned && qualityBusy
          ? "Waiting for quality checks…"
          : `Whole batch (${zipItems.length}) · Selected (${selectedZipCount})`}{" "}
        · {formatLabel(format)} · 200 MB maximum. Change format in Adjust.
      </p>
      <h3 className="batch-heading">Sheets</h3>
      <div className="editor-actions">
        <Button
          variant="secondary"
          disabled={!ready || Boolean(progress)}
          onClick={() => void sheet("contact", false)}
        >
          Contact sheet
        </Button>
        <Button
          variant="secondary"
          disabled={!ready || Boolean(progress)}
          onClick={() => void sheet("sprite", false)}
        >
          Sprite sheet + JSON
        </Button>
        <Button
          variant="secondary"
          disabled={!selectedReady || Boolean(progress)}
          onClick={() => void sheet("sprite", true)}
        >
          Selected sprites
        </Button>
      </div>
      <p className="text-xs text-muted">
        A contact sheet is one PNG with every cutout labelled. A sprite sheet is a transparent PNG
        plus a JSON atlas of frame positions, for games and CSS sprites.
      </p>
      {progress ? (
        <div className="editor-actions">
          <span role="status">{progress}</span>
          <Button variant="secondary" onClick={() => abort.current?.abort()}>
            Cancel export
          </Button>
        </div>
      ) : null}
      <p role="status" className="mt-3 text-sm wrap-anywhere">
        {message}
      </p>
    </EditorDialog>
  );
}

// The dialog unmounts this view on close. Filters and sorting never change batch order or exports.
function BatchList({
  quality,
  checking,
}: {
  readonly quality: ReadonlyMap<string, QualityResult>;
  readonly checking: boolean;
}) {
  const items = useWorkspace((s) => s.items);
  const selected = useWorkspace((s) => s.selectedIds);
  const excluded = useWorkspace((s) => s.excludedIds);
  const activeId = useWorkspace((s) => s.activeId);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BatchFilter>("all");
  const [sort, setSort] = useState<BatchSort>("batch");
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [query, filter, sort]);
  const rows = batchRows(items, quality, query, filter, sort);
  const filtered = Boolean(query.trim()) || filter !== "all";
  const selection = new Set(selected);
  const selectedCount = rows.filter(({ item }) => selection.has(item.id)).length;
  const hidden = selected.length - selectedCount;
  const allVisible = rows.length > 0 && selectedCount === rows.length;
  return (
    <>
      <div className="batch-tools">
        <label className="edit-label">
          Filename
          <span>
            <Search size={16} aria-hidden="true" />
            <input
              ref={search}
              type="search"
              placeholder="Search filenames"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </span>
        </label>
        <label className="edit-label">
          Status
          <select value={filter} onChange={(event) => setFilter(event.target.value as BatchFilter)}>
            <option value="all">All statuses</option>
            <option value="ready">Ready only</option>
            <option value="attention">Needs attention</option>
            <option value="warnings">Warnings</option>
            <option value="checking">Checking quality</option>
            <option value="processing">In progress</option>
            <option value="failed">Failed / stopped</option>
          </select>
        </label>
        <label className="edit-label">
          Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value as BatchSort)}>
            <option value="batch">Batch order</option>
            <option value="asc">Name A–Z</option>
            <option value="desc">Name Z–A</option>
            <option value="attention">Attention first</option>
          </select>
        </label>
      </div>
      <div className="batch-selection">
        <span className="text-sm text-muted tabular-nums" role="status">
          {rows.length} of {items.length} shown · {selected.length} selected
          {hidden ? ` (${hidden} hidden)` : ""}
        </span>
        <div className="flex flex-wrap gap-2">
          {filtered && (
            <Button
              onClick={() => {
                setQuery("");
                setFilter("all");
                search.current?.focus();
              }}
            >
              Clear filters
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={!rows.length}
            onClick={() => {
              if (!filtered) return useWorkspace.getState().selectAll();
              const visible = rows.map(({ item }) => item.id);
              useWorkspace.setState((state) => ({
                selectedIds: toggleVisible(state.selectedIds, visible),
              }));
            }}
          >
            {filtered
              ? allVisible
                ? "Deselect visible"
                : "Select visible"
              : allVisible
                ? "Deselect all"
                : "Select all"}
          </Button>
        </div>
      </div>
      {!rows.length ? (
        <p className="batch-empty text-sm text-muted">
          {checking && (filter === "ready" || filter === "attention" || filter === "warnings")
            ? "No matches yet. Quality checks are still running."
            : "No images match these filters."}
        </p>
      ) : (
        <ul ref={list} className="batch-list" aria-label="Batch results">
          {rows.map(({ item, label, retry, attention }) => (
            <li key={item.id}>
              <label className="batch-select">
                <input
                  type="checkbox"
                  aria-label={`Select ${item.name}`}
                  checked={selection.has(item.id)}
                  onChange={() => useWorkspace.getState().toggleSelected(item.id)}
                />
              </label>
              <button
                className="batch-name"
                onClick={() => useWorkspace.getState().selectItem(item.id)}
                aria-current={activeId === item.id ? "true" : undefined}
              >
                <span title={item.name}>{item.name}</span>
                <small data-attention={attention || undefined}>{label}</small>
              </button>
              {/* One group, so the actions wrap under the name together on a narrow screen. */}
              <span className="batch-actions">
                {retry ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={item.retryable === false}
                    onClick={() => useWorkspace.getState().retryItem(item.id)}
                    aria-label={`Retry ${item.name}`}
                  >
                    Retry
                  </Button>
                ) : null}
                {/* A toggle keeps its label; pressed means the image is left out of the ZIP. */}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={excluded.includes(item.id)}
                  aria-label={`Skip ZIP for ${item.name}`}
                  onClick={() => useWorkspace.getState().toggleExcluded(item.id)}
                >
                  Skip ZIP
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove “${item.name}” from this workspace? This also clears undo history and cannot be undone.`,
                      )
                    )
                      useWorkspace.getState().removeItem(item.id);
                  }}
                  aria-label={`Remove ${item.name}`}
                >
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
