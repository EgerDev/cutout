import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import { applyTone, sameTone, subjectLooks } from "@/lib/editor/subject-tone";
import { EditSlider } from "./edit-slider";

const controls = [
  ["exposure", "Exposure", 2],
  ["contrast", "Contrast", 100],
  ["saturation", "Saturation", 100],
  ["warmth", "Warmth", 100],
] as const;

export function SubjectToneControls() {
  const s = useWorkspace(activeSettings);
  const change = useWorkspace((state) => state.changeEdit);
  const [open, setOpen] = useState(false);
  const url = useWorkspace((state) =>
    open && state.phase === "adjusting"
      ? state.items.find((i) => i.id === state.activeId)?.resultUrl
      : null,
  );
  const strip = useRef<HTMLDivElement>(null);

  // Decode once, and only while the disclosure is open. Each thumbnail uses the
  // exact colour operation used by export, on the unadjusted cutout.
  useEffect(() => {
    if (!url) return;
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) return;
      const fit = Math.min(144 / image.naturalWidth, 96 / image.naturalHeight);
      strip.current?.querySelectorAll("canvas").forEach((canvas, index) => {
        const ctx = canvas.getContext("2d");
        const look = subjectLooks[index];
        if (!ctx || !look) return;
        const w = image.naturalWidth * fit,
          h = image.naturalHeight * fit;
        ctx.clearRect(0, 0, 144, 96);
        ctx.drawImage(image, (144 - w) / 2, (96 - h) / 2, w, h);
        const pixels = ctx.getImageData(0, 0, 144, 96);
        applyTone(pixels.data, look.tone);
        ctx.putImageData(pixels, 0, 0);
      });
    };
    image.src = url;
    return () => {
      image.onload = null;
    };
  }, [url]);

  return (
    <details className="edit-section" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Subject light &amp; colour</summary>
      <div className="look-strip" ref={strip} role="group" aria-label="Subject looks">
        {subjectLooks.map(({ name, tone }) => (
          <button
            key={name}
            type="button"
            className="swatch"
            aria-pressed={s.toneEnabled && sameTone(s, tone)}
            data-active={(s.toneEnabled && sameTone(s, tone)) || undefined}
            onClick={() => change({ ...tone, toneEnabled: true })}
          >
            <span className="swatch-face checker">
              <canvas key={url} width={144} height={96} aria-hidden="true" />
            </span>
            <span className="swatch-label">{name}</span>
          </button>
        ))}
      </div>
      {controls.map(([key, label, max]) => (
        <EditSlider
          key={key}
          label={label}
          unit={key === "exposure" ? "EV" : "%"}
          min={-max}
          max={max}
          step={key === "exposure" ? 0.1 : 1}
          value={s[key]}
          defaultValue={0}
          onChange={(value) => change({ [key]: value, toneEnabled: true }, key)}
        />
      ))}
      <label className="edit-check">
        <input
          type="checkbox"
          checked={s.toneEnabled}
          onChange={(e) => change({ toneEnabled: e.target.checked })}
        />
        Apply subject adjustments
      </label>
      <p className="edit-note">Turn off to compare. Choose Neutral to reset these four sliders.</p>
    </details>
  );
}
