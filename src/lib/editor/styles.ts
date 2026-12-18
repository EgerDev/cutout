import * as z from "zod/mini";
import { backgroundPatch, PRESETS, type EditSettings } from "./model.ts";

export const STYLES_KEY = "cutout.styles.v1";
export const STYLE_NAME_LENGTH = 48;
export const STYLE_LIMIT = 50;

const number = (low: number, high: number) => z.number().check(z.gte(low), z.lte(high));
const hex = z.string().check(z.regex(/^#[0-9a-f]{6}$/i));
const dimension = z.nullable(z.int().check(z.gte(1), z.lte(4096)));

// Project onto the same allowlist on save and on load. Never serialise a full
// EditSettings, even temporarily: it can contain strokes, blobs and local URLs.
const settings = z.object({
  toneEnabled: z.boolean(),
  exposure: number(-2, 2),
  contrast: number(-100, 100),
  saturation: number(-100, 100),
  warmth: number(-100, 100),
  background: z.discriminatedUnion("type", [
    z.object({ type: z.literal("transparent") }),
    z.object({ type: z.literal("color"), color: hex }),
    z.object({ type: z.literal("gradient"), from: hex, to: hex, angle: number(0, 360) }),
    z.object({ type: z.literal("blur") }),
  ]),
  blurAmount: number(2, 80),
  blurDepth: z.boolean(),
  preset: z.enum(PRESETS.map((preset) => preset.value)),
  trimPadding: number(0, 400),
  padding: number(0, 40),
  positionX: number(0, 100),
  positionY: number(0, 100),
  scale: number(50, 200),
  rotate: number(-180, 180),
  flipX: z.boolean(),
  exportWidth: dimension,
  exportHeight: dimension,
});
const style = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(STYLE_NAME_LENGTH)),
  settings,
});
export type SavedStyle = z.infer<typeof style>;

export function makeStyle(name: string, edits: EditSettings): SavedStyle {
  return style.parse({ name, settings: edits });
}

export function readStyles(raw: string | null) {
  if (!raw) return [];
  const entries = z.array(style).check(z.maxLength(STYLE_LIMIT)).parse(JSON.parse(raw));
  if (new Set(entries.map((entry) => entry.name)).size !== entries.length)
    throw new Error("Duplicate style names");
  return entries;
}

export function applyStyleTo(target: EditSettings, style: SavedStyle): EditSettings {
  const { background, blurAmount, blurDepth, ...patch } = style.settings;
  const changes = {
    ...patch,
    ...backgroundPatch(target, background),
    ...(background.type === "color" && { customColor: background.color }),
    ...(background.type === "blur" && { blurAmount, blurDepth }),
  };
  if (
    Object.entries(changes).every(([key, value]) =>
      key === "background"
        ? Object.entries(background).every(([k, v]) => Reflect.get(target.background, k) === v)
        : Reflect.get(target, key) === value,
    )
  )
    return target;
  return { ...target, ...changes };
}
