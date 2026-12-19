import { decorationDefaults, productMargin, type Decorations } from "./decoration-settings.ts";
import { neutralTone, type SubjectTone } from "./subject-tone.ts";
import type { BackgroundMode, ExportFormat } from "../formats.ts";

export type Point = Readonly<{ x: number; y: number }>;
export type Stroke = Readonly<{
  mode: "restore" | "erase";
  size: number;
  points: readonly Point[];
  hardness?: number;
  flow?: number;
  preserveDetails?: boolean;
}>;
export type Hint = Readonly<{
  kind: "keep" | "remove";
  size: number;
  points: readonly Point[];
  /**
   * Per point: the picked piece's share of the image. A point only acts on a piece of
   * about that size, so a removed speck that later merges into the subject can't take it.
   */
  areas?: readonly number[];
}>;
export type SubjectBox = Readonly<{ x: number; y: number; width: number; height: number }>;
/** Swap `from` for `to` in the cutout; `to: null` knocks the colour out. */
export type Recolor = Readonly<{ from: string; to: string | null }>;
export type Preset =
  | "original"
  | "trim"
  | "square"
  | "portrait"
  | "landscape"
  | "story"
  | "passport"
  | "product"
  | "profile"
  | "asset"
  | "amazon"
  | "etsy"
  | "ebay";
export const PRESETS: readonly { value: Preset; label: string }[] = [
  { value: "original", label: "Original size" },
  { value: "trim", label: "Trim to subject + padding" },
  { value: "square", label: "Square · 1:1" },
  { value: "portrait", label: "Portrait · 4:5" },
  { value: "landscape", label: "Landscape · 16:9" },
  { value: "story", label: "Story · 9:16" },
  { value: "passport", label: "Passport photo · 35×45 mm" },
  { value: "product", label: "Product · 1600 square" },
  { value: "profile", label: "Profile · 512 square" },
  { value: "asset", label: "Transparent asset · 1024 square" },
  { value: "amazon", label: "Amazon · 2000 square" },
  { value: "etsy", label: "Etsy · 2000 square" },
  { value: "ebay", label: "eBay · 1600 square" },
];
export type InspectMode = "composite" | "checker" | "white" | "black" | "overlay" | "mask" | "edge";
export const INSPECT_MODES: readonly InspectMode[] = [
  "composite",
  "checker",
  "white",
  "black",
  "overlay",
  "mask",
  "edge",
];
export const INSPECT_LABELS: Readonly<Record<InspectMode, string>> = {
  composite: "Composite",
  checker: "Transparency grid",
  white: "On white",
  black: "On black",
  overlay: "Red overlay",
  mask: "Grayscale mask",
  edge: "Edge band",
};
export type RemovalMode = "auto" | "quick" | "maximum";
export type DecontaminateMode = "off" | "auto" | "manual";
export type ShadowKind = "contact" | "cast" | "drop";
export const defaultCrop = {
  backgroundZoom: 100,
  backgroundX: 50,
  backgroundY: 50,
  backgroundMirror: false,
};
export type EditSettings = SubjectTone &
  Decorations &
  Readonly<typeof defaultCrop> &
  Readonly<{
    toneEnabled: boolean;
    exportFormat: ExportFormat;
    exportWidth: number | null;
    exportHeight: number | null;
    background: BackgroundMode;
    customColor: string;
    backgroundImageUrl: string | null;
    backgroundBlob: Blob | null;
    /** Blur radius in full-resolution output pixels. */
    blurAmount: number;
    /** Blur less where the original is near the camera (Depth Anything on device). */
    blurDepth: boolean;
    /** Pixels kept around the subject by the trim preset. */
    trimPadding: number;
    stripMetadata: boolean;
    feather: number;
    choke: number;
    strokes: readonly Stroke[];
    hints: readonly Hint[];
    recolors: readonly Recolor[];
    /** RGB distance (0-255) within which a colour counts as `from`. */
    recolorTolerance: number;
    preset: Preset;
    padding: number;
    positionX: number;
    positionY: number;
    scale: number;
    rotate: number;
    flipX: boolean;
    shadow: boolean;
    shadowKind: ShadowKind;
    shadowOpacity: number;
    shadowSoftness: number;
    shadowDistance: number;
    shadowAngle: number;
    shadowSpread: number;
    shadowColor: string;
    shadowPerspective: number;
    shadowSilhouette: boolean;
    decontaminate: DecontaminateMode;
    decontaminateAmount: number;
    decontaminateWidth: number;
    decontaminateColor: string | null;
    matchBackground: boolean;
    matchStrength: number;
    quality: number;
    targetKB: number | null;
  }>;
export const defaults: EditSettings = {
  ...decorationDefaults,
  ...defaultCrop,
  ...neutralTone,
  toneEnabled: true,
  exportFormat: "png",
  exportWidth: null,
  exportHeight: null,
  background: { type: "transparent" },
  customColor: "#f4f3ef",
  backgroundImageUrl: null,
  backgroundBlob: null,
  blurAmount: 28,
  blurDepth: false,
  trimPadding: 24,
  stripMetadata: false,
  feather: 0,
  choke: 0,
  strokes: [],
  hints: [],
  recolors: [],
  recolorTolerance: 24,
  preset: "original",
  padding: 10,
  positionX: 50,
  positionY: 50,
  scale: 100,
  rotate: 0,
  flipX: false,
  shadow: false,
  shadowKind: "contact",
  shadowOpacity: 25,
  shadowSoftness: 15,
  shadowDistance: 2,
  shadowAngle: 90,
  shadowSpread: 8,
  shadowColor: "#000000",
  shadowPerspective: 35,
  shadowSilhouette: true,
  decontaminate: "off",
  decontaminateAmount: 50,
  decontaminateWidth: 4,
  decontaminateColor: null,
  matchBackground: false,
  matchStrength: 50,
  quality: 92,
  targetKB: null,
};
export function backgroundPatch(settings: EditSettings, background: BackgroundMode) {
  return {
    background,
    exportFormat:
      background.type === "transparent" && settings.exportFormat === "jpeg"
        ? ("png" as const)
        : settings.exportFormat,
  };
}

export const FRAMING_KEYS = [
  "preset",
  "padding",
  "positionX",
  "positionY",
  "scale",
  "rotate",
  "flipX",
  "exportWidth",
  "exportHeight",
] as const satisfies readonly (keyof EditSettings)[];
export type SettingsMap = Readonly<Record<string, EditSettings>>;
export type HistoryEntry = Readonly<{ settings: SettingsMap; key: string; time: number }>;
const HISTORY_LABELS: Readonly<Record<string, string>> = {
  strokes: "Brush stroke",
  hints: "Subject mark",
  recolors: "Colour edit",
  recolorTolerance: "Colour tolerance",
  feather: "Feather",
  choke: "Expand / contract",
  background: "Background",
  customColor: "Background colour",
  "backgroundImageUrl,backgroundBlob,background": "Background image",
  backgroundPosition: "Position background",
  backgroundZoom: "Background zoom",
  backgroundX: "Background horizontal position",
  backgroundY: "Background vertical position",
  backgroundMirror: "Mirror background",
  "backgroundZoom,backgroundX,backgroundY,backgroundMirror": "Reset background crop",
  "exposure,contrast,saturation,warmth,toneEnabled": "Subject look",
  toneEnabled: "Apply subject adjustments",
  "positionX,positionY": "Align subject",
  blurAmount: "Blur amount",
  blurDepth: "Depth-aware blur",
  exportFormat: "Format",
  "exportWidth,exportHeight": "Export size",
  stripMetadata: "Strip metadata",
  padding: "Padding",
  trimPadding: "Trim padding",
  position: "Move subject",
  positionX: "Horizontal position",
  positionY: "Vertical position",
  scale: "Scale",
  rotate: "Rotate",
  flipX: "Flip",
  "scale,rotate,flipX": "Reset transform",
  "scale,rotate,flipX,positionX,positionY": "Reset transform",
  sticker: "Sticker outline",
  stickerPadding: "Sticker padding",
  stickerWidth: "Outline width",
  stickerColor: "Outline colour",
  watermarkPng: "Watermark",
  watermarkSize: "Watermark size",
  watermarkOpacity: "Watermark opacity",
  watermarkInset: "Watermark inset",
  watermarkPosition: "Watermark position",
  "watermark-batch": "Batch watermark",
  "fit-margin": "Fit product margin",
  shadow: "Shadow",
  shadowKind: "Shadow kind",
  shadowOpacity: "Shadow opacity",
  shadowSoftness: "Shadow softness",
  shadowDistance: "Shadow distance",
  shadowAngle: "Shadow direction",
  shadowSpread: "Shadow spread",
  shadowColor: "Shadow colour",
  shadowPerspective: "Shadow perspective",
  shadowSilhouette: "Shadow silhouette",
  decontaminate: "Edge colour",
  decontaminateAmount: "Edge colour amount",
  decontaminateWidth: "Edge width",
  decontaminateColor: "Edge colour sample",
  matchBackground: "Match background",
  matchStrength: "Match strength",
  quality: "Quality",
  targetKB: "Target file size",
  batch: "Batch settings",
  framing: "Match framing",
  "preset-batch": "Batch preset",
  redo: "Redo",
};
/** What a history entry changed, from its key (`item:group` or a batch name). */
export function historyLabel(key: string): string {
  const group = key.includes(":") ? key.slice(key.indexOf(":") + 1) : key;
  if (HISTORY_LABELS[group]) return HISTORY_LABELS[group]!;
  const keys = group.split(",");
  if (keys.includes("preset")) return "Preset";
  const first = keys[0] ?? group;
  return (
    HISTORY_LABELS[first] ?? first.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())
  );
}
export function recordHistory(
  history: readonly HistoryEntry[],
  settings: SettingsMap,
  key: string,
  time: number,
  coalesce = true,
): readonly HistoryEntry[] {
  const last = history.at(-1);
  if (coalesce && last?.key === key && time - last.time < 500)
    return [...history.slice(0, -1), { ...last, time }];
  return [...history.slice(-39), { settings, key, time }];
}
const ASPECTS: Partial<Record<Preset, number>> = {
  square: 1,
  portrait: 4 / 5,
  landscape: 16 / 9,
  story: 9 / 16,
};
/**
 * Canvas for an aspect preset: the source's longest side (512–2048 px) on the
 * preset's long edge, so a phone photo keeps its detail and a thumbnail stays
 * small; the subject is then fitted with padding like the fixed presets.
 */
export function aspectCanvas(
  preset: Preset,
  source?: { width: number; height: number },
): { width: number; height: number } | null {
  const aspect = ASPECTS[preset];
  if (!aspect) return null;
  const longest = Math.round(
    Math.min(2048, Math.max(512, Math.max(source?.width ?? 0, source?.height ?? 0) || 1600)),
  );
  return aspect >= 1
    ? { width: longest, height: Math.max(1, Math.round(longest / aspect)) }
    : { width: Math.max(1, Math.round(longest * aspect)), height: longest };
}
export function presetPatch(
  preset: Preset,
  source?: { width: number; height: number },
): Partial<EditSettings> {
  if (preset === "original")
    return {
      preset,
      exportWidth: null,
      exportHeight: null,
      positionX: 50,
      positionY: 50,
      scale: 100,
      rotate: 0,
      flipX: false,
    };
  if (preset === "trim")
    return {
      preset,
      exportWidth: null,
      exportHeight: null,
      positionX: 50,
      positionY: 50,
      scale: 100,
      rotate: 0,
      flipX: false,
    };
  const aspect = aspectCanvas(preset, source);
  if (aspect)
    return {
      preset,
      exportWidth: aspect.width,
      exportHeight: aspect.height,
      padding: 8,
      positionX: 50,
      positionY: 50,
      scale: 100,
      rotate: 0,
      flipX: false,
    };
  if (preset === "passport")
    // 35 x 45 mm at 300 dpi; head centred with room above, on plain white.
    return {
      preset,
      exportWidth: 413,
      exportHeight: 531,
      padding: 6,
      positionX: 50,
      positionY: 60,
      scale: 100,
      rotate: 0,
      flipX: false,
      background: { type: "color", color: "#ffffff" },
      exportFormat: "jpeg",
    };
  const size =
    preset === "profile"
      ? 512
      : preset === "asset"
        ? 1024
        : preset === "product" || preset === "ebay"
          ? 1600
          : 2000;
  const marketplace = preset === "amazon" || preset === "etsy" || preset === "ebay";
  return {
    preset,
    exportWidth: size,
    exportHeight: size,
    padding:
      preset === "profile"
        ? 16
        : marketplace
          ? Math.max(8, productMargin(preset)?.percent ?? 0)
          : 10,
    positionX: 50,
    positionY: 50,
    scale: 100,
    rotate: 0,
    flipX: false,
    background:
      preset === "product" || marketplace
        ? { type: "color", color: "#ffffff" }
        : { type: "transparent" },
    exportFormat: "png",
  };
}
export function framingPatch(
  source: EditSettings,
): Pick<EditSettings, (typeof FRAMING_KEYS)[number]> {
  return {
    preset: source.preset,
    padding: source.padding,
    positionX: source.positionX,
    positionY: source.positionY,
    scale: source.scale,
    rotate: source.rotate,
    flipX: source.flipX,
    exportWidth: source.exportWidth,
    exportHeight: source.exportHeight,
  };
}
export function cycleInspect(mode: InspectMode): InspectMode {
  const index = INSPECT_MODES.indexOf(mode);
  return INSPECT_MODES[(index + 1) % INSPECT_MODES.length] ?? "composite";
}
export function identityTransform(settings: EditSettings) {
  return settings.scale === 100 && settings.rotate === 0 && !settings.flipX;
}
export type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;
function positionAxis(inset: number, available: number, size: number, percent: number) {
  if (size <= available) return inset + ((available - size) * percent) / 100;
  // When scaled beyond the frame, moving the slider right still shifts the subject right.
  return inset + (available - size) * (1 - percent / 100);
}

export function placement(
  bounds: Rect,
  width: number,
  height: number,
  settings: EditSettings,
): Rect {
  const factor = settings.scale / 100;
  if (settings.preset === "original") {
    const bw = Math.max(1, bounds.width);
    const bh = Math.max(1, bounds.height);
    const fit = Math.min(width / bw, height / bh);
    const sw = bw * fit * factor;
    const sh = bh * fit * factor;
    return {
      x: positionAxis(0, width, sw, settings.positionX),
      y: positionAxis(0, height, sh, settings.positionY),
      width: sw,
      height: sh,
    };
  }
  if (settings.preset === "trim") {
    // The crop (subject plus padding, in output pixels) is contained and centred in the
    // canvas, so a smaller preview or sheet cell, or an explicit export size, scales both.
    const pad = trimPad(settings);
    const crop = trimCanvas(bounds, settings);
    const fit = Math.min(width / Math.max(1, crop.width), height / Math.max(1, crop.height));
    const inset = pad * fit;
    const sw = bounds.width * fit * factor;
    const sh = bounds.height * fit * factor;
    return {
      x: positionAxis(inset, width - 2 * inset, sw, settings.positionX),
      y: positionAxis(inset, height - 2 * inset, sh, settings.positionY),
      width: sw,
      height: sh,
    };
  }
  const inset = (Math.min(width, height) * settings.padding) / 100;
  const availW = width - 2 * inset;
  const availH = height - 2 * inset;
  const fit = Math.min(availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height));
  const sw = bounds.width * fit * factor;
  const sh = bounds.height * fit * factor;
  return {
    x: positionAxis(inset, availW, sw, settings.positionX),
    y: positionAxis(inset, availH, sh, settings.positionY),
    width: sw,
    height: sh,
  };
}
export function trimPad(settings: Pick<EditSettings, "trimPadding">) {
  return Math.max(0, Math.round(settings.trimPadding));
}
/**
 * Repositions an uncropped "original" frame using the subject's actual bounds inside it:
 * 50% keeps exact original pixel alignment, 0%/100% align the subject cleanly to the frame
 * edges (or pan smoothly when zoomed larger than the frame) without cliffs across 100% scale.
 */
export function offsetOriginalPlacement(
  dest: Rect,
  frame: Readonly<{ width: number; height: number }>,
  subject: Rect,
  width: number,
  height: number,
  settings: Pick<EditSettings, "positionX" | "positionY" | "rotate" | "flipX">,
): Rect {
  const cx0 = (width - dest.width) / 2;
  const cy0 = (height - dest.height) / 2;
  const fw = Math.max(1, frame.width);
  const fh = Math.max(1, frame.height);
  const ox = settings.flipX ? fw - subject.x - subject.width : subject.x;
  const subjW = (subject.width / fw) * dest.width;
  const subjH = (subject.height / fh) * dest.height;
  const relX = ((ox + subject.width / 2) / fw - 0.5) * dest.width;
  const relY = ((subject.y + subject.height / 2) / fh - 0.5) * dest.height;
  const rad = (settings.rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const subjCenterX = width / 2 + (relX * cos - relY * sin);
  const subjCenterY = height / 2 + (relX * sin + relY * cos);
  const visW = subjW * Math.abs(cos) + subjH * Math.abs(sin);
  const visH = subjW * Math.abs(sin) + subjH * Math.abs(cos);
  const edgeLeft = -(subjCenterX - visW / 2);
  const edgeRight = width - (subjCenterX + visW / 2);
  const edgeTop = -(subjCenterY - visH / 2);
  const edgeBottom = height - (subjCenterY + visH / 2);
  const minDx = Math.min(0, edgeLeft, edgeRight);
  const maxDx = Math.max(0, edgeLeft, edgeRight);
  const minDy = Math.min(0, edgeTop, edgeBottom);
  const maxDy = Math.max(0, edgeTop, edgeBottom);
  const dx =
    settings.positionX <= 50
      ? minDx * (1 - settings.positionX / 50)
      : maxDx * ((settings.positionX - 50) / 50);
  const dy =
    settings.positionY <= 50
      ? minDy * (1 - settings.positionY / 50)
      : maxDy * ((settings.positionY - 50) / 50);
  return { x: cx0 + dx, y: cy0 + dy, width: dest.width, height: dest.height };
}
/** Output size of the trim preset: the subject's bounds plus padding on each side. */
export function trimCanvas(bounds: Rect, settings: Pick<EditSettings, "trimPadding">) {
  const pad = trimPad(settings);
  return { width: bounds.width + 2 * pad, height: bounds.height + 2 * pad };
}
export function scaleRect(rect: Rect, percent: number): Rect {
  const factor = percent / 100;
  if (factor === 1) return rect;
  const cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  const width = rect.width * factor,
    height = rect.height * factor;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}
export function uniqueNames(names: readonly string[], extension: string): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const base =
      name
        .normalize("NFC")
        .replace(/\.[^.]*$/, "")
        .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
        .trim()
        .slice(0, 100) || "image";
    let candidate = `${base}-cutout.${extension}`,
      suffix = 2;
    while (used.has(candidate.toLowerCase())) candidate = `${base}-cutout-${suffix++}.${extension}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

/** Keep nearest undo/redo steps first. Only backgrounds kept alive by history cost bytes. */
export function boundHistory(
  settings: SettingsMap,
  past: readonly HistoryEntry[],
  future: readonly SettingsMap[],
) {
  const seen = new Set(Object.values(settings).map((s) => s.backgroundBlob));
  let bytes = 0,
    undo = 0,
    redo = 0;
  const fits = (map: SettingsMap) => {
    const added = new Set(
      Object.values(map)
        .map((s) => s.backgroundBlob)
        .filter((b): b is Blob => b !== null && !seen.has(b)),
    );
    const cost = [...added].reduce((sum, b) => sum + b.size, 0);
    // Preserve at least one step even when a single background alone exceeds the budget.
    if (cost && bytes + cost > 64_000_000 && undo + redo > 0) return false;
    for (const blob of added) seen.add(blob);
    bytes += cost;
    return true;
  };
  for (let distance = 0; distance < Math.max(past.length, future.length); distance++) {
    if (distance === undo && undo < past.length && fits(past[past.length - undo - 1]!.settings))
      undo++;
    if (distance === redo && redo < future.length && fits(future[redo]!)) redo++;
  }
  return { settings, past: past.slice(past.length - undo), future: future.slice(0, redo) };
}
/**
 * Each distinct background converted once and the result shared, so items that shared one
 * background before a save share one Blob after resume: history and its byte budget count a
 * Blob once. A store can hand back one copy per item (WebKit's IndexedDB does), so blobs of
 * the same type and size are also compared by content. Validate one background at a time.
 */
export async function shareBackgrounds<T>(
  blobs: readonly (Blob | null | undefined)[],
  convert: (blob: Blob) => Promise<T>,
): Promise<(T | null)[]> {
  const digests = new Map<Blob, Promise<string | null>>();
  const digest = (blob: Blob) => {
    let pending = digests.get(blob);
    if (!pending) {
      pending = globalThis.crypto?.subtle
        ? blob
            .arrayBuffer()
            .then((bytes) => crypto.subtle.digest("SHA-256", bytes))
            .then((hash) => Array.from(new Uint8Array(hash), (b) => b.toString(16)).join(","))
            .catch(() => null)
        : Promise.resolve(null);
      digests.set(blob, pending);
    }
    return pending;
  };
  const owners = new Map<Blob, Promise<T | null>>();
  const out: (T | null)[] = [];
  for (const blob of blobs) {
    if (!blob) {
      out.push(null);
      continue;
    }
    let owner = owners.get(blob);
    for (const [seen, result] of owners) {
      if (owner) break;
      if (seen.size !== blob.size || seen.type !== blob.type) continue;
      const a = await digest(seen);
      const b = await digest(blob);
      if (a !== null && a === b) owner = result;
    }
    if (!owner) owners.set(blob, (owner = convert(blob).catch(() => null)));
    out.push(await owner);
  }
  return out;
}
export function restoreSettings(
  settings: EditSettings,
  validatedBackground: Blob | null,
): EditSettings {
  const url = validatedBackground ? URL.createObjectURL(validatedBackground) : null;
  return {
    ...settings,
    backgroundBlob: validatedBackground ?? settings.backgroundBlob,
    backgroundImageUrl: url,
    background: settings.background.type === "image" ? { type: "image", url } : settings.background,
  };
}
