import { cycleInspect, INSPECT_LABELS, INSPECT_MODES, type InspectMode } from "./model.ts";

export { cycleInspect, INSPECT_LABELS, INSPECT_MODES };
export type { InspectMode };

export function inspectFill(mode: InspectMode): string | null {
  if (mode === "white") return "#ffffff";
  // Mask and edge views have no plate: they are derived from the subject's alpha.
  if (mode === "black") return "#000000";
  return null;
}
