import { formatExtension, type ExportFormat } from "../formats.ts";
import { aspectCanvas, type EditSettings } from "./model.ts";

export const zipSizes = ["square", "portrait", "story"] as const;
export type ZipSize = (typeof zipSizes)[number];
export const defaultPattern = "{name}-cutout";

export function zipSettings(
  settings: EditSettings,
  source: { width: number; height: number },
  size: ZipSize | null,
): EditSettings {
  if (!size) return settings;
  // Applying a preset normally resets rotation, scale, alignment and padding.
  // For an export copy only the canvas changes.
  const { width, height } = aspectCanvas(size, source)!;
  return { ...settings, preset: size, exportWidth: width, exportHeight: height };
}

function safeStem(value: string) {
  const clean = value
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
    .trim();
  // Leave room for the size, duplicate counter and extension on 255-byte filesystems.
  let stem = "";
  let bytes = 0;
  for (const char of clean) {
    const code = char.codePointAt(0)!;
    bytes += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (bytes > 220 || stem.length + char.length > 100) break;
    stem += char;
  }
  return stem.trimEnd() || "image";
}

/** Called on the final, ordered output selection for both the preview and the ZIP writer. */
export function archiveNames(
  items: readonly { name: string; id?: string; size?: ZipSize | null }[],
  format: ExportFormat,
  pattern = defaultPattern,
) {
  const used = new Set<string>();
  const numbers = new Map<string | number, number>();
  const extension = formatExtension(format);
  const template = pattern.trim() || defaultPattern;
  return items.map(({ name, id, size }, index) => {
    const key = id ?? index;
    if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
    const number = String(numbers.get(key)).padStart(3, "0");
    const source = safeStem(name.replace(/\.[^.]*$/, ""));
    const stem =
      template === defaultPattern
        ? `${source}-cutout`
        : safeStem(
            template.replace(/\{name\}|\{n\}/g, (token) => (token === "{name}" ? source : number)),
          );
    let base = stem + (size ? `-${size}` : "");
    if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(base)) base = "_" + base;
    let candidate = `${base}.${extension}`;
    let suffix = 2;
    while (used.has(candidate.toUpperCase().normalize("NFC")))
      candidate = `${base}-${suffix++}.${extension}`;
    used.add(candidate.toUpperCase().normalize("NFC"));
    return candidate;
  });
}
