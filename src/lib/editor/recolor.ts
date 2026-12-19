import { clampByte } from "../byte.ts";
import { parseHexColor } from "./decontaminate.ts";

/** Replace `from` with `to`; `to: null` knocks the colour out (transparent). */
export type Recolor = Readonly<{ from: string; to: string | null }>;

/**
 * Applies colour swaps and knock-outs to a cutout's pixels. A pixel closer to
 * `from` than `tolerance` is swapped outright; between one and two tolerances
 * it is treated as a mix of that colour and its neighbour's, so anti-aliased
 * rims and JPEG noise follow the swap without a hard fringe. Knock-outs unmix
 * the rim pixel from the removed colour the way the paper key does, so the
 * remaining colour keeps its own hue at partial alpha.
 */
export function applyRecolors(
  data: Uint8ClampedArray,
  recolors: readonly Recolor[],
  tolerance: number,
) {
  const rules = recolors.flatMap((rule) => {
    const from = parseHexColor(rule.from);
    if (!from) return [];
    const to = rule.to === null ? null : parseHexColor(rule.to);
    if (rule.to !== null && !to) return [];
    const lFrom = 0.2126 * from.r + 0.7152 * from.g + 0.0722 * from.b;
    const lTo = to ? 0.2126 * to.r + 0.7152 * to.g + 0.0722 * to.b : 0;
    const brightMix = lTo > 180 ? (lTo - 180) / 75 : 0;
    return [{ from, to, lFrom, brightMix }];
  });
  if (!rules.length) return;
  const tol = Math.max(1, tolerance);
  const inner = tol * tol,
    outer = 4 * tol * tol;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a === 0) continue;
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!;
    for (const { from, to, lFrom, brightMix } of rules) {
      const dr = r - from.r;
      const dg = g - from.g;
      const db = b - from.b;
      const d2 = dr * dr + dg * dg + db * db;
      if (d2 > outer) continue;
      // Share of this pixel that is the matched colour: 1 inside, smoothstep fade to 0 at 2x.
      let t: number;
      if (d2 <= inner) t = 1;
      else {
        const u = Math.max(0, Math.min(1, (2 * tol - Math.sqrt(d2)) / tol));
        t = u * u * (3 - 2 * u);
      }
      if (to) {
        const lPx = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const dl = lPx - lFrom;
        // Preserve shading folds and highlights proportionally when swapping to a new hue.
        const lumScale = lFrom > 12 ? Math.max(0.15, Math.min(2.2, lPx / lFrom)) : 1;
        const shadedR = to.r * lumScale * (1 - brightMix) + (to.r + dl) * brightMix;
        const shadedG = to.g * lumScale * (1 - brightMix) + (to.g + dl) * brightMix;
        const shadedB = to.b * lumScale * (1 - brightMix) + (to.b + dl) * brightMix;
        const targetR = shadedR + (dr - dl) * 0.5;
        const targetG = shadedG + (dg - dl) * 0.5;
        const targetB = shadedB + (db - dl) * 0.5;
        data[i] = clampByte(r + (targetR - r) * t);
        data[i + 1] = clampByte(g + (targetG - g) * t);
        data[i + 2] = clampByte(b + (targetB - b) * t);
      } else {
        const keep = 1 - t;
        if (keep <= 0.004) {
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
          data[i + 3] = 0;
        } else {
          // Unmix the remaining colour from the removed one at coverage `keep`.
          data[i] = clampByte((r - from.r * t) / keep);
          data[i + 1] = clampByte((g - from.g * t) / keep);
          data[i + 2] = clampByte((b - from.b * t) / keep);
          data[i + 3] = clampByte(a * keep);
        }
      }
      break;
    }
  }
}
