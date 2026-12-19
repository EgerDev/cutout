import { activeSettings } from "./state.ts";
import type { WorkspaceState } from "../workspace-store.ts";
import type { EditSettings } from "./model.ts";
import { MATTE_PREVIEW_MAX, encodeCanvas } from "./canvas.ts";
import { renderCanvas } from "./render.ts";
import { classifyError } from "../errors.ts";
import { closePreview } from "./resources.ts";

type Store = Readonly<{
  getState: () => WorkspaceState;
  setState: (patch: Partial<WorkspaceState>) => void;
  subscribe: (fn: (next: WorkspaceState, old: WorkspaceState) => void) => () => void;
}>;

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

function previewLooksSame(a: EditSettings, b: EditSettings) {
  if (a === b) return true;
  for (const key of Object.keys(a) as (keyof EditSettings)[]) {
    if (key === "quality" || key === "targetKB" || key === "stripMetadata") continue;
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function matteChanged(a: EditSettings, b: EditSettings) {
  if (a === b) return false;
  return MATTE_KEYS.some((key) => a[key] !== b[key]);
}

type PreviewJob = Readonly<{
  result: Blob;
  source: File;
  edits: EditSettings;
  mode: WorkspaceState["inspectMode"];
}>;

export function installEditorPreview(store: Store) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: AbortController | undefined;
  let inFlight = false;
  let dirty = false;
  let queued: PreviewJob | null = null;
  const owned = new Set<string>();
  let ownedBitmap: ImageBitmap | null = null;
  const revoke = () => {
    for (const url of owned) URL.revokeObjectURL(url);
    owned.clear();
    closePreview(ownedBitmap);
    ownedBitmap = null;
  };
  const flush = () => {
    timer = undefined;
    const job = queued;
    if (!job) return;
    queued = null;
    dirty = false;
    abort?.abort();
    const controller = new AbortController();
    abort = controller;
    const signal = controller.signal;
    inFlight = true;
    store.setState({ previewBusy: true });
    void (async () => {
      let url: string | undefined;
      let bitmap: ImageBitmap | undefined;
      try {
        const canvas = await renderCanvas(
          { result: job.result, source: job.source, settings: job.edits },
          { maxSide: 1200, matteMaxSide: MATTE_PREVIEW_MAX, mode: job.mode, signal },
        );
        let width = 0,
          height = 0;
        try {
          width = canvas.width;
          height = canvas.height;
          // The stage paints bitmaps directly; the mask view's DOM fallback is a
          // CSS mask-image and still needs a URL.
          if (job.mode === "mask") url = URL.createObjectURL(await encodeCanvas(canvas));
          else bitmap = await createImageBitmap(canvas);
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
        signal.throwIfAborted();
        if (!url && !bitmap) {
          if (!dirty) store.setState({ previewBusy: false });
          return;
        }
        revoke();
        if (url) owned.add(url);
        ownedBitmap = bitmap ?? null;
        store.setState({
          previewUrl: url ?? null,
          previewBitmap: bitmap ?? null,
          previewWidth: width,
          previewHeight: height,
          previewBusy: dirty && Boolean(queued),
        });
      } catch (error) {
        if (url) URL.revokeObjectURL(url);
        closePreview(bitmap);
        if (!signal.aborted)
          store.setState({
            previewBusy: false,
            errorMessage: classifyError(error).message,
          });
      } finally {
        if (abort === controller) {
          inFlight = false;
          if (dirty && queued) {
            dirty = false;
            flush();
          }
        }
      }
    })();
  };
  store.subscribe((state, old) => {
    const item = state.items.find((i) => i.id === state.activeId),
      before = old.items.find((i) => i.id === old.activeId);
    const edits = activeSettings(state),
      previous = activeSettings(old);
    if (
      item?.resultBlob === before?.resultBlob &&
      item?.id === before?.id &&
      state.inspectMode === old.inspectMode &&
      previewLooksSame(edits, previous)
    )
      return;
    const switched =
      item?.id !== before?.id || item?.resultBlob !== before?.resultBlob || !item?.resultBlob;
    if (switched) {
      clearTimeout(timer);
      timer = undefined;
      abort?.abort();
      abort = undefined;
      inFlight = false;
      dirty = false;
      queued = null;
      if (item?.id !== before?.id || !item?.resultBlob) {
        revoke();
        store.setState({ previewUrl: null, previewBitmap: null, previewBusy: false });
      }
      if (!item?.resultBlob) return;
    }
    if (!item?.resultBlob) return;
    queued = { result: item.resultBlob, source: item.source, edits, mode: state.inspectMode };
    const expensive =
      switched || state.inspectMode !== old.inspectMode || matteChanged(edits, previous);
    const delay = expensive ? 36 : 16;
    if (inFlight) {
      if (expensive) {
        abort?.abort();
        abort = undefined;
        inFlight = false;
        dirty = false;
        if (timer === undefined) timer = setTimeout(flush, delay);
      } else {
        dirty = true;
      }
      return;
    }
    if (timer === undefined) timer = setTimeout(flush, delay);
  });
}
