import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/lib/workspace-store";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportFormats, formatLabel } from "@/lib/formats";
import { activeSettings } from "@/lib/editor/state";
import { trimCanvas, type EditSettings, type Rect } from "@/lib/editor/model";
import { useExportCaps } from "./use-export-caps";
import { onRadioKeyDown } from "./radio-keys";
import { cn } from "@/lib/utils";

const STRIP_NOTE =
  "Removes EXIF, location and similar data from downloads, and offers the original without it.";

export function ExportFields({ className }: { className?: string }) {
  const exporting = useWorkspace((s) => s.exporting);
  const saved = useWorkspace((s) => s.saved);
  const background = useWorkspace((s) => activeSettings(s).background);
  const exportFormat = useWorkspace((s) => activeSettings(s).exportFormat);
  const stripMetadata = useWorkspace((s) => activeSettings(s).stripMetadata);
  const exportWidth = useWorkspace((s) => activeSettings(s).exportWidth);
  const exportHeight = useWorkspace((s) => activeSettings(s).exportHeight);
  const sourceWidth = useWorkspace((s) => s.items.find((i) => i.id === s.activeId)?.width ?? 0);
  const sourceHeight = useWorkspace((s) => s.items.find((i) => i.id === s.activeId)?.height ?? 0);
  // Trim sizes itself to the subject, not the source: show what the download will measure.
  const trim = useTrimSize();
  const width = exportWidth ?? (trim ? trim.width : sourceWidth);
  const height = exportHeight ?? (trim ? trim.height : sourceHeight);
  const hasExtras = useWorkspace((s) => Boolean(s.metadata?.extras));
  const caps = useExportCaps();
  const formats = exportFormats(caps);
  // A restored or linked format this browser can't encode (HEIC, AVIF) stays the setting until
  // the user picks another; meanwhile the first offered format keeps the group's one Tab stop.
  const tabStop = formats.includes(exportFormat) ? exportFormat : formats[0];
  return (
    <div className={cn("export-fields", className)}>
      <div
        role="radiogroup"
        aria-label="Export format"
        className="format-picker"
        onKeyDown={onRadioKeyDown}
      >
        {formats.map((format) => (
          <button
            key={format}
            type="button"
            role="radio"
            aria-checked={exportFormat === format}
            tabIndex={format === tabStop ? 0 : -1}
            onClick={() => useWorkspace.getState().setExportFormat(format)}
            className="format-option"
          >
            {formatLabel(format)}
          </button>
        ))}
      </div>
      {exportFormat === "jpeg" && background.type === "transparent" ? (
        <p className="edit-note">JPG has no transparency, so the background becomes white.</p>
      ) : null}
      <SizeInputs
        width={width}
        height={height}
        onSize={(w, h) => {
          // One typed side keeps the trim crop's shape, not the source's; until that shape is
          // measured there is nothing correct to derive the other side from.
          if (trim && (trim.width === 0 || trim.height === 0) && (w === null) !== (h === null))
            return;
          if (trim && trim.width > 0 && trim.height > 0 && (w === null) !== (h === null)) {
            const ratio = trim.width / trim.height;
            w ??= Math.max(1, Math.round((h ?? 1) * ratio));
            h ??= Math.max(1, Math.round(w / ratio));
          }
          useWorkspace.getState().setExportSize(w, h);
        }}
      />
      <Button
        disabled={exporting}
        aria-busy={exporting}
        variant="primary"
        className="mt-2 w-full"
        onClick={() => void useWorkspace.getState().downloadActive(exportFormat)}
      >
        {exporting ? "Exporting…" : saved ? "Saved" : `Download ${formatLabel(exportFormat)}`}
      </Button>
      <label className="edit-check export-strip" title={STRIP_NOTE}>
        <input
          type="checkbox"
          checked={stripMetadata}
          aria-describedby="strip-metadata-note"
          onChange={(event) => useWorkspace.getState().setStripMetadata(event.target.checked)}
        />
        Strip metadata
      </label>
      <span id="strip-metadata-note" className="sr-only">
        {STRIP_NOTE}
      </span>
      {stripMetadata && hasExtras ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-1 w-full"
          onClick={() => void useWorkspace.getState().downloadOriginal()}
        >
          <ShieldCheck className="size-4" aria-hidden="true" />
          Download original, cleaned
        </Button>
      ) : null}
    </div>
  );
}

type TrimKey = Readonly<{ result: Blob; source: File; settings: EditSettings }>;

function sameMatte(a: TrimKey, b: TrimKey) {
  return (
    a.result === b.result &&
    a.source === b.source &&
    MATTE_KEYS.every((key) => a.settings[key] === b.settings[key])
  );
}
const MATTE_KEYS = [
  "strokes",
  "hints",
  "recolors",
  "recolorTolerance",
  "feather",
  "choke",
  "decontaminate",
  "decontaminateAmount",
  "decontaminateWidth",
  "decontaminateColor",
] as const satisfies readonly (keyof EditSettings)[];

/**
 * The trim preset's full-resolution output size while no size is typed: null otherwise,
 * 0 × 0 while it is measured. Bounds come from the export's own matte, so the numbers
 * match the download; padding changes reuse them.
 */
function useTrimSize(): { width: number; height: number } | null {
  const item = useWorkspace((s) => s.items.find((i) => i.id === s.activeId));
  const settings = useWorkspace(activeSettings);
  const wanted =
    settings.preset === "trim" &&
    (settings.exportWidth === null || settings.exportHeight === null) &&
    Boolean(item?.resultBlob);
  const [measured, setMeasured] = useState<{ key: TrimKey; bounds: Rect } | null>(null);
  const result = item?.resultBlob ?? null,
    source = item?.source ?? null;
  const current = wanted && result && source ? { result, source, settings } : null;
  const fresh = current && measured && sameMatte(measured.key, current) ? measured : null;
  const latest = useRef(current);
  latest.current = current;
  const stale = Boolean(current && !fresh);
  useEffect(() => {
    const key = latest.current;
    if (!stale || !key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // The renderer loads with the first preview; don't pull it into this panel's chunk.
      void import("@/lib/editor/render")
        .then(({ subjectBounds }) => subjectBounds(key, controller.signal))
        .then(
          (bounds) => {
            if (!controller.signal.aborted) setMeasured({ key, bounds });
          },
          () => {
            /* The size stays blank; the export reports its own failure. */
          },
        );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // Re-measure only when the matte itself can change, not on every edit or re-render.
  }, [
    stale,
    result,
    source,
    settings.strokes,
    settings.hints,
    settings.recolors,
    settings.recolorTolerance,
    settings.feather,
    settings.choke,
    settings.decontaminate,
    settings.decontaminateAmount,
    settings.decontaminateWidth,
    settings.decontaminateColor,
  ]);
  if (!current) return null;
  if (!fresh) return { width: 0, height: 0 };
  const crop = trimCanvas(fresh.bounds, settings);
  return {
    width: Math.max(1, Math.round(crop.width)),
    height: Math.max(1, Math.round(crop.height)),
  };
}

/**
 * The number inputs must not commit on every keystroke: each intermediate
 * value ("1", "16", "160") used to overwrite both dimensions and collapse the
 * aspect ratio. Drafts commit on blur or Enter instead.
 */
function SizeInputs({
  width,
  height,
  onSize,
}: {
  width: number;
  height: number;
  onSize: (width: number | null, height: number | null) => void;
}) {
  const [widthDraft, setWidthDraft] = useState(() => (width ? String(width) : ""));
  const [heightDraft, setHeightDraft] = useState(() => (height ? String(height) : ""));
  useEffect(() => setWidthDraft(width ? String(width) : ""), [width]);
  useEffect(() => setHeightDraft(height ? String(height) : ""), [height]);

  const commit = (draft: string, reset: string, axis: "width" | "height") => {
    const text = draft.trim();
    const value = Number(text);
    if (text !== "" && Number.isFinite(value) && value >= 1) {
      const size = Math.round(value);
      // Tabbing through an untouched field must not turn an automatic size into a fixed one.
      if (String(size) === reset) return;
      if (axis === "width") onSize(size, null);
      else onSize(null, size);
      return;
    }
    if (axis === "width") setWidthDraft(reset);
    else setHeightDraft(reset);
  };

  return (
    <div className="export-size">
      <label className="size-field">
        Width
        <input
          type="number"
          min={1}
          max={4096}
          inputMode="numeric"
          disabled={!width || !height}
          value={widthDraft}
          onChange={(event) => setWidthDraft(event.target.value)}
          onBlur={() => commit(widthDraft, width ? String(width) : "", "width")}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      <label className="size-field">
        Height
        <input
          type="number"
          min={1}
          max={4096}
          inputMode="numeric"
          disabled={!width || !height}
          value={heightDraft}
          onChange={(event) => setHeightDraft(event.target.value)}
          onBlur={() => commit(heightDraft, height ? String(height) : "", "height")}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
    </div>
  );
}
