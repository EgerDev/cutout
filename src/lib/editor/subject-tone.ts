import { applyColorMatch } from "./match-color.ts";

export type SubjectTone = Readonly<{
  exposure: number;
  contrast: number;
  saturation: number;
  warmth: number;
}>;

export const neutralTone: SubjectTone = { exposure: 0, contrast: 0, saturation: 0, warmth: 0 };
export const subjectLooks = [
  { name: "Neutral", tone: neutralTone },
  { name: "Bright", tone: { exposure: 0.4, contrast: 10, saturation: 8, warmth: 0 } },
  { name: "Warm", tone: { exposure: 0.1, contrast: 8, saturation: 6, warmth: 30 } },
  { name: "Mono", tone: { exposure: 0, contrast: 15, saturation: -100, warmth: 0 } },
] as const;

export function sameTone(a: SubjectTone, b: SubjectTone) {
  return (
    a.exposure === b.exposure &&
    a.contrast === b.contrast &&
    a.saturation === b.saturation &&
    a.warmth === b.warmth
  );
}

export function hasTone(settings: SubjectTone & { toneEnabled: boolean }) {
  return settings.toneEnabled && !sameTone(settings, neutralTone);
}

/** Apply after automatic colour matching. Both passes preserve the mask. */
export function applyTone(data: Uint8ClampedArray, tone: SubjectTone) {
  applyColorMatch(
    data,
    {
      exposure: tone.exposure,
      contrast: tone.contrast / 100,
      saturation: tone.saturation / 100,
      temperature: tone.warmth / 250,
      tint: 0,
    },
    100,
  );
}
