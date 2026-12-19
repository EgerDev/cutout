import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent,
} from "react";
import { Blend, Brush, Eraser, Redo2, Slash, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import {
  MATTE_PREVIEW_MAX,
  canvas2d,
  matteInputFor,
  paintStroke,
  sourceBitmap,
} from "@/lib/editor/canvas";
import {
  StrokeMask,
  compositeMask,
  releaseStrokeScratch,
  type SmartGuide,
} from "@/lib/editor/soft-stroke";
import { MAX_SIZE, MIN_SIZE, penStrokeSize } from "@/lib/brush-pressure";
import { isTypingTarget } from "@/lib/utils";
import type { Point, Stroke } from "@/lib/editor/model";
import { EditorDialog } from "./editor-dialog";
import { EditorGuide } from "./editor-guide";
import { ModeTile, OriginalToggle } from "./editor-panel";
import { surfaceWidth, useCanvasZoom } from "./use-canvas-zoom";
import { ZoomControls } from "./zoom-controls";
import "./brush-precision.css";

type Mode = Stroke["mode"];
type Backdrop = "checker" | "dark" | "light";
type Gesture = {
  pointer: number;
  mode: Mode;
  size: number;
  hardness: number;
  flow: number;
  preserveDetails: boolean;
  line: boolean;
  points: Point[];
  /** Earlier parts of a stroke too long for one (4096 points each), saved as strokes of their own. */
  done: Point[][];
  /** Soft or partial strokes share one mask, so overlaps never build up. */
  mask: StrokeMask | null;
};
/** What this dialog edits: nothing reaches the workspace until Apply. */
type Draft = Readonly<{
  /** The image the dialog opened on, which Apply writes to even if another becomes active. */
  id: string;
  start: readonly Stroke[];
  strokes: readonly Stroke[];
  redo: readonly Stroke[];
}>;

const MAX_STROKES = 500;
const MAX_SNAPSHOTS = 12;
/** The renderer clamps stroke opacity at 2%. */
const MIN_FLOW = 2;
const SIZE_STEPS = 1000;
/** Size presets as fractions of the image's short side, with the dot drawn on each chip. */
const SIZE_PRESETS = [
  [0.01, 4],
  [0.025, 7],
  [0.05, 11],
  [0.1, 17],
  [0.2, 26],
] as const;
/** Edge presets: softness in percent (0 is a hard edge, 100 fades from the centre). */
const EDGE_PRESETS = [
  ["Hard", 0],
  ["Soft", 50],
  ["Feather", 100],
] as const;
const BACKDROPS: readonly { value: Backdrop; label: string }[] = [
  { value: "checker", label: "Checker" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
];
/** One scale for the readout: the chips name the presets, the value says how soft. */
const edgeLabel = (softness: number) => (softness ? `Soft ${softness}%` : "Hard");
/** Size slider is logarithmic: fine control for small brushes, still reaching 30%. */
const sizeAt = (step: number) => MIN_SIZE * (MAX_SIZE / MIN_SIZE) ** (step / SIZE_STEPS);
const stepOf = (size: number) =>
  Math.round((Math.log(size / MIN_SIZE) / Math.log(MAX_SIZE / MIN_SIZE)) * SIZE_STEPS);
const clampSize = (size: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));

type Snapshot = { strokes: readonly Stroke[]; bitmap: ImageBitmap };

function sameStrokeList(a: readonly Stroke[], b: readonly Stroke[]) {
  return a.length === b.length && a.every((stroke, i) => stroke === b[i]);
}

function strokeFor(
  {
    mode,
    size,
    hardness,
    flow,
    preserveDetails,
  }: Pick<Gesture, "mode" | "size" | "hardness" | "flow" | "preserveDetails">,
  points: readonly Point[],
): Stroke {
  return {
    mode,
    size,
    points,
    ...(hardness < 100 ? { hardness } : {}),
    ...(flow < 100 ? { flow } : {}),
    ...(preserveDetails ? { preserveDetails: true } : {}),
  };
}

export function BrushEditor({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const item = useWorkspace((s) => s.items.find((i) => i.id === (draft?.id ?? s.activeId)));
  const [mode, setMode] = useState<Mode>("erase"),
    [size, setSize] = useState(0.05),
    [softness, setSoftness] = useState(0),
    [flow, setFlow] = useState(100),
    [smart, setSmart] = useState(false),
    [line, setLine] = useState(false),
    [overlay, setOverlay] = useState(false),
    [backdrop, setBackdrop] = useState<Backdrop>("checker"),
    [original, setOriginal] = useState(false),
    [note, setNote] = useState("");
  const hardness = 100 - softness;
  const [loaded, setLoaded] = useState<{ result: Blob; strokes: readonly Stroke[] } | null>(null),
    [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    ghost = useRef<HTMLCanvasElement>(null),
    source = useRef<HTMLCanvasElement | null>(null),
    sourcePixels = useRef<SmartGuide | null>(null),
    cleanBase = useRef<{ result: Blob; sourceFile: File; bitmap: ImageBitmap } | null>(null),
    snapshots = useRef<Snapshot[]>([]),
    base = useRef<ImageBitmap | null>(null),
    gesture = useRef<Gesture | null>(null),
    guide = useRef<SVGLineElement>(null),
    keyboardPoint = useRef<Point | null>(null),
    cursorRef = useRef<HTMLDivElement>(null),
    innerCursorRef = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement>(null),
    surface = useRef<HTMLDivElement>(null),
    flash = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceFile = item?.source,
    result = item?.resultBlob,
    strokes = draft?.strokes;
  const ready = Boolean(strokes && loaded?.result === result && loaded?.strokes === strokes);
  const endpoint = strokes?.at(-1)?.points.at(-1);

  const getGuide = useCallback((): SmartGuide | undefined => {
    if (sourcePixels.current) return sourcePixels.current;
    const plate = source.current;
    if (!plate || !plate.width || !plate.height) return undefined;
    const read = plate
      .getContext("2d", { willReadFrequently: true })
      ?.getImageData(0, 0, plate.width, plate.height);
    if (read) sourcePixels.current = read;
    return read ?? undefined;
  }, []);

  const findSnapshot = useCallback((key: readonly Stroke[]) => {
    const list = snapshots.current;
    const index = list.findIndex((entry) => sameStrokeList(entry.strokes, key));
    if (index < 0) return undefined;
    const [hit] = list.splice(index, 1);
    if (!hit) return undefined;
    list.push(hit);
    return hit.bitmap;
  }, []);

  const cacheSnapshot = useCallback((key: readonly Stroke[], bitmap: ImageBitmap) => {
    const list = snapshots.current;
    const index = list.findIndex((entry) => sameStrokeList(entry.strokes, key));
    if (index >= 0) {
      const [existing] = list.splice(index, 1);
      if (existing && existing.bitmap !== bitmap) existing.bitmap.close();
    }
    list.push({ strokes: key, bitmap });
    while (list.length > MAX_SNAPSHOTS) {
      const oldest = list.shift();
      if (oldest && oldest.bitmap !== bitmap) oldest.bitmap.close();
    }
    base.current = bitmap;
  }, []);

  // A fresh draft from the workspace each time the dialog opens; closing discards it.
  useEffect(() => {
    const state = useWorkspace.getState();
    if (!open || !state.activeId) return;
    const start = activeSettings(state).strokes;
    setDraft({ id: state.activeId, start, strokes: start, redo: [] });
    setMode("erase");
    setSmart(false);
    setLine(false);
    setOverlay(false);
    setBackdrop("checker");
    setOriginal(false);
    setNote("");
    return () => setDraft(null);
  }, [open]);

  /** A masked stroke painted live, which the canvas already shows as it will render. */
  const live = useRef<Stroke | null>(null);
  // What `base` currently shows, so an appended stroke can be painted on top instead of rebuilt.
  const painted = useRef<{ result: Blob; strokes: readonly Stroke[] } | null>(null);
  useEffect(() => {
    if (!open) return;
    return () => {
      gesture.current = null;
      painted.current = null;
      base.current = null;
      for (const entry of snapshots.current) entry.bitmap.close();
      snapshots.current = [];
      cleanBase.current?.bitmap.close();
      cleanBase.current = null;
      sourcePixels.current = null;
      if (source.current) {
        source.current.width = 0;
        source.current.height = 0;
        source.current = null;
      }
      releaseStrokeScratch();
    };
  }, [open, result, sourceFile]);
  useEffect(() => {
    if (!open || !sourceFile || !result || !strokes) return;
    let cancelled = false;
    const last = painted.current,
      target = canvas.current,
      stroke = strokes.at(-1);

    // Instant undo/redo hit from the snapshot ring: zero re-encode or stroke replay.
    const snap = last?.result === result ? findSnapshot(strokes) : undefined;
    if (snap && target) {
      const ctx = target.getContext("2d");
      if (ctx) {
        live.current = null;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(snap, 0, 0);
        base.current = snap;
        painted.current = { result, strokes };
        setLoaded(painted.current);
        return;
      }
    }

    if (
      last?.result === result &&
      stroke &&
      strokes.length === last.strokes.length + 1 &&
      last.strokes.every((s, i) => s === strokes[i]) &&
      target &&
      base.current &&
      source.current
    ) {
      // One new stroke (drawn or redone): replay it on the snapshot, no full-size re-render.
      const ctx = target.getContext("2d");
      if (ctx) {
        if (live.current === stroke) live.current = null;
        else {
          ctx.clearRect(0, 0, target.width, target.height);
          ctx.drawImage(base.current, 0, 0);
          paintStroke(
            ctx,
            stroke,
            source.current,
            target.width,
            target.height,
            stroke.preserveDetails ? getGuide() : undefined,
          );
        }
        void createImageBitmap(target).then(
          (next) => {
            if (cancelled) return next.close();
            cacheSnapshot(strokes, next);
            painted.current = { result, strokes };
            setLoaded(painted.current);
          },
          (e: unknown) => {
            if (!cancelled) setError(e instanceof Error ? e.message : "Could not update the brush.");
          },
        );
        return () => {
          cancelled = true;
        };
      }
    }

    // Undo past the snapshot window: replay in memory on cleanBase without decoding or PNG roundtrip.
    if (
      cleanBase.current?.result === result &&
      cleanBase.current.sourceFile === sourceFile &&
      target &&
      source.current
    ) {
      const ctx = target.getContext("2d");
      if (ctx) {
        live.current = null;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(cleanBase.current.bitmap, 0, 0, target.width, target.height);
        const guideData = strokes.some((s) => s.preserveDetails) ? getGuide() : undefined;
        for (const s of strokes)
          paintStroke(ctx, s, source.current, target.width, target.height, guideData);
        void createImageBitmap(target).then(
          (next) => {
            if (cancelled) return next.close();
            cacheSnapshot(strokes, next);
            painted.current = { result, strokes };
            setLoaded(painted.current);
          },
          (e: unknown) => {
            if (!cancelled) setError(e instanceof Error ? e.message : "Could not update the brush.");
          },
        );
        return () => {
          cancelled = true;
        };
      }
    }

    setLoaded(null);
    setError("");
    gesture.current = null;
    hideCursor();
    void (async () => {
      let bitmap: ImageBitmap | undefined,
        plate: Awaited<ReturnType<typeof sourceBitmap>> | undefined;
      try {
        // The editor shows at most MATTE_PREVIEW_MAX, so replay strokes on the cached preview copy.
        const work = await matteInputFor(result, MATTE_PREVIEW_MAX);
        bitmap = await createImageBitmap(work.blob);
        plate = await sourceBitmap(sourceFile, bitmap.width, bitmap.height);
        if (cancelled) return;
        const target = canvas.current;
        if (!target) return;
        const scale = Math.min(1, MATTE_PREVIEW_MAX / Math.max(bitmap.width, bitmap.height));
        target.width = Math.round(bitmap.width * scale);
        target.height = Math.round(bitmap.height * scale);
        const ctx = target.getContext("2d");
        if (!ctx) throw new Error("Canvas is unavailable");
        const layer = canvas2d(target.width, target.height, { willReadFrequently: true });
        layer.context.drawImage(plate.bitmap, 0, 0, target.width, target.height);
        ctx.drawImage(bitmap, 0, 0, target.width, target.height);
        const cleanBitmap = await createImageBitmap(target);
        if (cancelled) {
          cleanBitmap.close();
          layer.canvas.width = 0;
          layer.canvas.height = 0;
          return;
        }
        // The photo under the cutout: Show original, and the faded guide in Restore.
        const under = ghost.current;
        if (under) {
          under.width = target.width;
          under.height = target.height;
          under.getContext("2d")?.drawImage(layer.canvas, 0, 0);
        }
        if (source.current) {
          source.current.width = 0;
          source.current.height = 0;
        }
        source.current = layer.canvas;
        sourcePixels.current = null;
        cleanBase.current?.bitmap.close();
        cleanBase.current = { result, sourceFile, bitmap: cleanBitmap };
        for (const entry of snapshots.current) entry.bitmap.close();
        snapshots.current = [];
        if (strokes.length > 0) {
          const guideData = strokes.some((s) => s.preserveDetails) ? getGuide() : undefined;
          for (const s of strokes)
            paintStroke(ctx, s, layer.canvas, target.width, target.height, guideData);
        }
        const nextBase = await createImageBitmap(target);
        if (cancelled) {
          nextBase.close();
          return;
        }
        cacheSnapshot(strokes, nextBase);
        painted.current = { result, strokes };
        setLoaded(painted.current);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not open the brush.");
      } finally {
        bitmap?.close();
        plate?.release();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, result, sourceFile, strokes, cacheSnapshot, findSnapshot, getGuide]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (isTypingTarget(event.target)) return;
      if (document.querySelector('.editor-guide[data-state="open"]')) return;
      const key = event.key.toLowerCase();
      // Option and AltGr produce the bracket characters on several keyboard layouts.
      if ((key === "[" || key === "]") && !event.metaKey && (!event.ctrlKey || event.altKey)) {
        event.preventDefault();
        setSize((value) => clampSize(value * (key === "]" ? 1.2 : 1 / 1.2)));
        showSize();
        return;
      }
      if (event.altKey) return;
      if (event.metaKey || event.ctrlKey) {
        if (event.repeat || (key !== "z" && key !== "y")) return;
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo();
        else undo();
        return;
      }
      if (event.repeat) return;
      if (key === "e") setMode("erase");
      else if (key === "r") setMode("restore");
      else if (key === "x") setMode((value) => (value === "erase" ? "restore" : "erase"));
      else if (key === "s") setSmart((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // undo/redo/showSize use functional updates and refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(
    () => () => {
      if (flash.current) clearTimeout(flash.current);
    },
    [],
  );

  function addStrokes(made: readonly Stroke[]) {
    if ((strokes?.length ?? 0) + made.length > MAX_STROKES) {
      setNote(`That’s ${MAX_STROKES} strokes, the most one image keeps. Undo some first.`);
      live.current = null;
      redraw();
      return;
    }
    setNote("");
    setDraft((d) => d && { ...d, strokes: [...d.strokes, ...made], redo: [] });
  }
  function undo() {
    if (gesture.current) return;
    setDraft((d) => {
      const last = d?.strokes.at(-1);
      if (!d || !last) return d;
      return { ...d, strokes: d.strokes.slice(0, -1), redo: [last, ...d.redo] };
    });
  }
  function redo() {
    if (gesture.current) return;
    if (keyboardPoint.current) hideCursor();
    setDraft((d) => {
      const [next, ...rest] = d?.redo ?? [];
      if (!d || !next) return d;
      return { ...d, strokes: [...d.strokes, next], redo: rest };
    });
  }
  const dirty = Boolean(
    draft &&
    (draft.strokes.length !== draft.start.length ||
      draft.strokes.some((s, i) => s !== draft.start[i])),
  );
  function apply() {
    if (draft && dirty)
      useWorkspace.getState().changeEdit({ strokes: draft.strokes }, undefined, draft.id);
    onOpenChange(false);
  }

  function redraw() {
    const c = canvas.current,
      ctx = c?.getContext("2d");
    if (c && ctx && base.current) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(base.current, 0, 0);
    }
  }
  /** Drop the stroke in progress without recording it (a pinch or a pan started). */
  function cancelGesture() {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    try {
      canvas.current?.releasePointerCapture(g.pointer);
    } catch {
      /* already released */
    }
    hideCursor();
    if (!g.line) redraw();
  }
  const zoomer = useCanvasZoom(viewport, surface, { enabled: open, onGestureStart: cancelGesture });
  const { zoom } = zoomer;

  function pointFromRect(clientX: number, clientY: number, r: DOMRect): Point {
    return {
      x: Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width))),
      y: Math.max(0, Math.min(1, (clientY - r.top) / Math.max(1, r.height))),
    };
  }
  function point(e: PointerEvent<HTMLCanvasElement>): Point {
    return pointFromRect(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  }
  function paintLive(points: readonly Point[], g: Gesture) {
    const c = canvas.current,
      ctx = c?.getContext("2d");
    if (!c || !ctx || !source.current) return;
    if (!g.mask) {
      paintStroke(ctx, { mode: g.mode, size: g.size, points }, source.current, c.width, c.height);
      return;
    }
    const [a, b = a] = points.map((p) => ({ x: p.x * c.width, y: p.y * c.height }));
    const rect = a && b ? g.mask.add(a, b, g.preserveDetails ? getGuide() : undefined) : null;
    if (!rect || !base.current) return;
    // Repaint the touched area from the snapshot through the whole stroke's mask.
    ctx.clearRect(rect.x, rect.y, rect.width, rect.height);
    ctx.drawImage(
      base.current,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
    );
    compositeMask(ctx, g.mask, rect, g.mode, source.current, g.flow / 100);
  }
  /** Move a lightweight guide while aiming. Rasterize the segment only on release. */
  function aim(from: Point, to: Point) {
    const path = guide.current;
    if (!path) return;
    path.setAttribute("x1", `${from.x * 100}%`);
    path.setAttribute("y1", `${from.y * 100}%`);
    path.setAttribute("x2", `${to.x * 100}%`);
    path.setAttribute("y2", `${to.y * 100}%`);
    path.style.display = "block";
  }
  const ring = useCallback(
    (x: number, y: number, fraction: number) => {
      const c = canvas.current,
        outer = cursorRef.current;
      if (!c || !outer) return;
      const r = c.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const diameter = Math.max(4, Math.round(fraction * Math.min(r.width, r.height)));
      outer.style.width = `${diameter}px`;
      outer.style.height = `${diameter}px`;
      outer.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      outer.style.display = "block";
      const inner = innerCursorRef.current;
      if (inner) {
        const core = Math.max(2, Math.round((diameter * hardness) / 100));
        inner.style.width = `${core}px`;
        inner.style.height = `${core}px`;
        inner.style.display = hardness < 100 ? "block" : "none";
      }
    },
    [hardness],
  );
  // Unlike the mouse, the keyboard cursor stays on the same image pixel when zooming.
  useLayoutEffect(() => {
    const at = keyboardPoint.current;
    if (!at) return;
    const r = canvas.current?.getBoundingClientRect();
    if (r) ring(at.x * r.width, at.y * r.height, size);
  }, [ring, size, zoom]);
  function updateCursor(e: PointerEvent<HTMLCanvasElement>) {
    if (original || zoomer.isBusy()) return hideCursor();
    if (keyboardPoint.current) hideCursor();
    if (flash.current) clearTimeout(flash.current);
    const r = e.currentTarget.getBoundingClientRect();
    pointerAt.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    ring(
      e.clientX - r.left,
      e.clientY - r.top,
      gesture.current?.size ?? penStrokeSize(size, e.pointerType, e.pressure),
    );
  }
  function hideCursor() {
    keyboardPoint.current = null;
    if (cursorRef.current) cursorRef.current.style.display = "none";
    if (guide.current) guide.current.style.display = "none";
  }

  // In Line mode the focused viewport doubles as a keyboard target. Keep ordinary
  // arrow-key scrolling everywhere else. The step is in original image pixels.
  function placePoint(e: ReactKeyboardEvent<HTMLDivElement>) {
    const c = canvas.current;
    if (!line || !ready || original || !c || !item || gesture.current || zoomer.isBusy()) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    const p = keyboardPoint.current ?? endpoint ?? { x: 0.5, y: 0.5 };
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      const points = endpoint && (endpoint.x !== p.x || endpoint.y !== p.y) ? [endpoint, p] : [p];
      addStrokes([strokeFor({ mode, size, hardness, flow, preserveDetails: smart }, points)]);
      hideCursor();
      return;
    }
    const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const dy = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const next = {
      x: Math.max(0, Math.min(1, p.x + (dx * step) / (item.width || c.width))),
      y: Math.max(0, Math.min(1, p.y + (dy * step) / (item.height || c.height))),
    };
    if (flash.current) clearTimeout(flash.current);
    keyboardPoint.current = next;
    const r = c.getBoundingClientRect();
    ring(next.x * r.width, next.y * r.height, size);
    if (endpoint) aim(endpoint, next);
    cursorRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  /** Show the brush at its new size: under the pointer, or mid-view for a moment. */
  function showSize(next?: number) {
    const c = canvas.current,
      vp = viewport.current,
      at = pointerAt.current;
    if (keyboardPoint.current) return;
    if (at && !original) {
      requestAnimationFrame(() => ring(at.x, at.y, next ?? sizeRef.current));
      return;
    }
    if (!c || !vp) return;
    const r = c.getBoundingClientRect(),
      v = vp.getBoundingClientRect();
    requestAnimationFrame(() =>
      ring(v.left + v.width / 2 - r.left, v.top + v.height / 2 - r.top, next ?? sizeRef.current),
    );
    if (flash.current) clearTimeout(flash.current);
    flash.current = setTimeout(hideCursor, 800);
  }
  /** Where the pointer is over the canvas (canvas-relative CSS px), or null off it. */
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  const sizeRef = useRef(size);
  useEffect(() => {
    sizeRef.current = size;
  }, [size]);

  function down(e: PointerEvent<HTMLCanvasElement>) {
    updateCursor(e);
    if (!ready || original || gesture.current || e.button !== 0 || zoomer.isBusy()) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic / lost pointers still record the stroke */
    }
    const c = e.currentTarget;
    const strokeSize = penStrokeSize(size, e.pointerType, e.pressure);
    const radius = Math.max(0.5, (strokeSize * Math.min(c.width, c.height)) / 2);
    const straight = line || e.shiftKey;
    const p = point(e);
    const start = straight && endpoint ? endpoint : p;
    const g: Gesture = {
      pointer: e.pointerId,
      mode,
      size: strokeSize,
      hardness,
      flow,
      preserveDetails: smart,
      line: straight,
      points: [start],
      done: [],
      mask:
        !straight && (hardness < 100 || flow < 100 || smart)
          ? new StrokeMask(0, 0, c.width, c.height, radius, (radius * hardness) / 100)
          : null,
    };
    gesture.current = g;
    if (straight) aim(start, p);
    else paintLive(g.points, g);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    updateCursor(e);
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (g.line) {
      const last = g.points.at(-1);
      if (last) aim(last, pointFromRect(e.clientX, e.clientY, rect));
      return;
    }
    const raw =
      typeof e.nativeEvent.getCoalescedEvents === "function"
        ? e.nativeEvent.getCoalescedEvents()
        : [];
    const samples = raw.length ? raw : [e.nativeEvent];
    const minStep = Math.max(0.0008, Math.min(0.008, g.size * 0.06));
    for (const sample of samples) {
      const p = pointFromRect(sample.clientX, sample.clientY, rect);
      const last = g.points.at(-1);
      if (!last) continue;
      if (Math.hypot(p.x - last.x, p.y - last.y) < minStep) continue;
      if (g.points.length >= 4096) {
        g.done.push(g.points);
        g.points = [last];
      }
      g.points.push(p);
      paintLive([last, p], g);
    }
  }
  function end(e: PointerEvent<HTMLCanvasElement>, cancel = false) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (cancel) return cancelGesture();
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    if (g.line) {
      hideCursor();
      const p = point(e);
      const start = g.points[0];
      if (start && (p.x !== start.x || p.y !== start.y)) g.points.push(p);
    }
    const made = [...g.done, g.points].map((points) => strokeFor(g, points));
    // A masked stroke already sits on the canvas exactly as it renders.
    if (g.mask && made.length === 1) live.current = made[0] ?? null;
    addStrokes(made);
  }

  const count = strokes?.length ?? 0;
  const shortSide = Math.min(item?.width ?? 0, item?.height ?? 0);
  const presetLabel = (fraction: number) =>
    shortSide
      ? `${Math.max(1, Math.round(fraction * shortSide))} px`
      : `${(fraction * 100).toFixed(1)}%`;
  const sizeLabel = presetLabel(size);
  const hint = original
    ? "Turn off Original to keep painting."
    : line
      ? endpoint
        ? "Tap to connect points. Drag to aim."
        : "Tap a start point, then an end point."
      : overlay
        ? "Red shows the removed areas."
        : smart
          ? mode === "erase"
            ? "Smart edge protects nearby colours while erasing."
            : "Smart edge restores matching colours without bringing back the backdrop."
          : mode === "erase"
            ? "Paint to erase. Shift-click draws a line."
            : "Paint to restore the faded areas.";
  const status =
    error ||
    (!ready
      ? "Preparing brush…"
      : `${count} ${count === 1 ? "stroke" : "strokes"} · ${mode === "erase" ? "Erase" : "Restore"}`);

  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Brush"
      description="Nothing changes until you apply."
      actions={<EditorGuide title="How the brush works" items={BRUSH_GUIDE} />}
      wide
    >
      {/* The tool panel: a column beside the canvas on a desktop, rows under it on a phone. */}
      <div className="editor-side brush-panel">
        <div className="editor-section editor-mode">
          <div className="editor-section-label" aria-hidden="true">
            Mode
          </div>
          <div role="group" aria-label="Brush mode" className="editor-tools mode-tiles">
            <ModeTile
              icon={Eraser}
              label="Erase"
              hint="Paint away what shouldn’t be there"
              keycap="E"
              pressed={mode === "erase"}
              onClick={() => setMode("erase")}
            />
            <ModeTile
              icon={Brush}
              label="Restore"
              hint="Bring back what the cutout lost"
              keycap="R"
              pressed={mode === "restore"}
              onClick={() => setMode("restore")}
            />
          </div>
        </div>
        <div className="editor-section editor-settings">
          <div className="editor-section-head" aria-hidden="true">
            <span className="editor-section-label">Brush</span>
            <span className="key-hint">
              <kbd>[</kbd>
              <kbd>]</kbd>
              size
            </span>
          </div>
          <div className="brush-control">
            <div className="brush-control-head">
              <span>Size</span>
              <output>{sizeLabel}</output>
            </div>
            <div role="group" aria-label="Size presets" className="brush-chips size-chips">
              {SIZE_PRESETS.map(([preset, dot]) => (
                <button
                  key={preset}
                  type="button"
                  className="brush-chip size-chip"
                  aria-pressed={Math.abs(size - preset) / preset < 0.01}
                  aria-label={`Size ${presetLabel(preset)}`}
                  title={presetLabel(preset)}
                  onClick={() => {
                    setSize(preset);
                    showSize(preset);
                  }}
                >
                  <span className="size-dot" style={{ width: dot, height: dot }} />
                </button>
              ))}
            </div>
            <input
              className="brush-range"
              aria-label="Brush size"
              aria-valuetext={sizeLabel}
              aria-keyshortcuts="[ ]"
              type="range"
              min="0"
              max={SIZE_STEPS}
              value={stepOf(size)}
              style={{ "--fill": `${(stepOf(size) / SIZE_STEPS) * 100}%` } as CSSProperties}
              onChange={(e) => {
                const next = sizeAt(Number(e.target.value));
                setSize(next);
                showSize(next);
              }}
            />
          </div>
          <div className="brush-control">
            <div className="brush-control-head">
              <span>Edge</span>
              <output>{edgeLabel(softness)}</output>
            </div>
            <div role="group" aria-label="Edge presets" className="brush-chips edge-chips">
              {EDGE_PRESETS.map(([label, value]) => (
                <button
                  key={label}
                  type="button"
                  className="brush-chip edge-chip"
                  aria-pressed={softness === value}
                  onClick={() => setSoftness(value)}
                >
                  <span
                    className="edge-dab"
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle closest-side, var(--color-fg) ${100 - value}%, transparent 100%)`,
                    }}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <input
              className="brush-range edge-range"
              aria-label="Edge softness"
              aria-valuetext={edgeLabel(softness)}
              type="range"
              min="0"
              max="100"
              value={softness}
              onChange={(e) => setSoftness(Number(e.target.value))}
            />
          </div>
          <div className="brush-precision">
            <label className="brush-flow">
              <span>Flow</span>
              <input
                className="brush-range"
                aria-label="Brush flow"
                aria-valuetext={`${flow}%`}
                type="range"
                min={MIN_FLOW}
                max="100"
                value={flow}
                style={
                  { "--fill": `${((flow - MIN_FLOW) / (100 - MIN_FLOW)) * 100}%` } as CSSProperties
                }
                onChange={(e) => setFlow(Number(e.target.value))}
              />
              <span aria-hidden="true">{flow}%</span>
            </label>
            <div className="brush-chips">
              <button
                type="button"
                className="brush-chip"
                aria-label="Smart edge"
                aria-pressed={smart}
                aria-keyshortcuts="S"
                title="Follow colour edges around hair and fine details (S)"
                onClick={() => setSmart(!smart)}
              >
                <Sparkles aria-hidden="true" className="size-4" />
                Smart
              </button>
              <button
                type="button"
                className="brush-chip"
                aria-label="Straight line"
                aria-pressed={line}
                title="Draw from the last point (Shift-click)"
                onClick={() => setLine(!line)}
              >
                <Slash aria-hidden="true" className="size-4" />
                Line
              </button>
              <button
                type="button"
                className="brush-chip"
                aria-label="Mask overlay"
                aria-pressed={overlay}
                title="Show removed areas in red"
                onClick={() => {
                  setOriginal(false);
                  setOverlay(!overlay);
                }}
              >
                <Blend aria-hidden="true" className="size-4" />
                Mask
              </button>
            </div>
          </div>
          <div className="brush-backdrop" role="group" aria-label="Canvas backdrop">
            <span className="brush-backdrop-label">Backdrop</span>
            <div className="brush-backdrop-pills">
              {BACKDROPS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="brush-backdrop-pill"
                  data-backdrop={option.value}
                  aria-pressed={backdrop === option.value}
                  aria-label={`${option.label} backdrop`}
                  title={`${option.label} backdrop`}
                  onClick={() => {
                    setOriginal(false);
                    setOverlay(false);
                    setBackdrop(option.value);
                  }}
                />
              ))}
            </div>
          </div>
          <p role="status" className="editor-note">
            {note || hint}
          </p>
        </div>
        <div className="editor-section editor-history-section">
          <div className="editor-section-label" aria-hidden="true">
            History
          </div>
          {/* One unit, so a wrapping tool row never splits Undo from Redo. */}
          <span className="editor-history">
            <Button
              size="icon"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              disabled={!count}
              onClick={undo}
            >
              <Undo2 className="size-4" />
            </Button>
            <Button
              size="icon"
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              disabled={!draft?.redo.length}
              onClick={redo}
            >
              <Redo2 className="size-4" />
            </Button>
          </span>
        </div>
      </div>
      <div className="canvas-stage">
        <div
          ref={viewport}
          className={`brush-viewport stage-viewport${zoomer.spaceHeld ? " space-pan" : ""}`}
          tabIndex={0}
          role="group"
          aria-label="Scrollable brush canvas"
          aria-description={
            line ? "Use arrow keys to aim. Press Enter to place the next point." : undefined
          }
          onKeyDown={placePoint}
          onBlur={() => {
            if (keyboardPoint.current) hideCursor();
          }}
        >
          <div
            ref={surface}
            className="brush-surface stage-surface"
            data-backdrop={backdrop !== "checker" ? backdrop : undefined}
            style={{ width: surfaceWidth(zoom, item?.width ?? 1, item?.height ?? 1) }}
          >
            <canvas
              ref={ghost}
              className="brush-ghost"
              aria-hidden="true"
              style={{ opacity: original || overlay ? 1 : mode === "restore" ? 0.3 : 0 }}
            />
            <canvas
              ref={canvas}
              className={overlay ? "brush-mask-overlay" : undefined}
              aria-label={`${mode === "erase" ? "Erase" : "Restore"} brush canvas`}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={(e) => end(e)}
              onPointerCancel={(e) => end(e, true)}
              onPointerEnter={updateCursor}
              onPointerLeave={() => {
                pointerAt.current = null;
                hideCursor();
              }}
              onLostPointerCapture={(e) => {
                hideCursor();
                end(e, true);
              }}
              style={{
                visibility: original ? "hidden" : "visible",
                cursor: original ? "default" : "none",
                imageRendering: zoom >= 200 ? "pixelated" : "auto",
              }}
            />
            <svg className="brush-line-guide" aria-hidden="true">
              <line ref={guide} />
              {line && endpoint && !original && (
                <circle cx={`${endpoint.x * 100}%`} cy={`${endpoint.y * 100}%`} r="4" />
              )}
            </svg>
            <div
              ref={cursorRef}
              className="brush-cursor-ring"
              data-smart={smart || undefined}
              aria-hidden="true"
            >
              <div ref={innerCursorRef} className="brush-cursor-inner" />
              <div className={`brush-cursor-dot ${mode}`} />
            </div>
          </div>
        </div>
        <OriginalToggle
          pressed={original}
          onClick={() => {
            cancelGesture();
            hideCursor();
            setOverlay(false);
            setOriginal(!original);
          }}
        />
        <ZoomControls {...zoomer} />
      </div>
      <div className="editor-footer">
        <p role="status" aria-live="polite" className="editor-status">
          {status}
        </p>
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!dirty} onClick={apply}>
          Apply
        </Button>
      </div>
    </EditorDialog>
  );
}

const BRUSH_GUIDE = [
  [
    "Erase",
    "Paint over anything the cutout kept by mistake: background, a shadow, a stray object. Press E.",
  ],
  [
    "Restore",
    "Brings back pixels from your photo where the cutout cut too much. The photo shows faded under the cutout so you can see what you’ll get back. Press R, or X to switch between the two.",
  ],
  [
    "Size",
    "Shown in pixels of your image. [ and ] make the brush smaller or bigger; with a stylus, a light touch starts a thinner stroke.",
  ],
  [
    "Edge",
    "Hard paints a crisp edge. Soft fades out towards the rim, so erasing around hair, fur or glass blends instead of leaving a cut line. The inner ring on the cursor is where it stops being full strength.",
  ],
  [
    "Flow",
    "Lower the strength to erase or restore a little at a time. Passing over the same spot in one stroke keeps the same strength. Lift and paint again to build it up.",
  ],
  [
    "Smart edge",
    "Follows the colour under the centre of your brush so erasing or restoring stops naturally at hair, fur and sharp object edges. Press S.",
  ],
  [
    "Backdrop",
    "Switch between Checker, Dark and Light backdrops to spot light halos or dark fringes as you paint. The backdrop is for preview only.",
  ],
  [
    "Straight line",
    "Shift-click to connect the last point to a new one. Or turn on Line and tap each point in turn. Drag to aim, then lift to draw. Turn off Line to paint freely again.",
  ],
  [
    "Keyboard drawing",
    "With Line on, focus the canvas. Use the arrow keys to move one pixel or Shift and an arrow to move ten. Press Enter to place each point, starting at the centre or the last point.",
  ],
  [
    "Mask overlay",
    "Mask shows the original photo with removed areas in red. A lighter tint means some of the photo is still visible. The tint stays out of your download.",
  ],
  [
    "Zoom and move",
    "⌘/Ctrl-scroll or pinch zooms where you point; + and − zoom, 0 fits. Hold Space and drag (or drag with the middle button) to move around.",
  ],
  [
    "Undo, Cancel, Apply",
    "Undo and Redo (Ctrl+Z, Ctrl+Shift+Z) step through strokes, including ones you applied before. Nothing touches your image until Apply; Cancel throws this session’s strokes away.",
  ],
] as const;
