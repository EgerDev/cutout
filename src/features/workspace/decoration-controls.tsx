import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import { decorationDefaults, watermarkPositions } from "@/lib/editor/decoration-settings";
import { EditSlider } from "./edit-slider";

export function DecorationControls() {
  const s = useWorkspace(activeSettings);
  const change = useWorkspace((state) => state.changeEdit);
  const id = useWorkspace((state) => state.activeId);
  return (
    <>
      <details className="edit-section">
        <summary>Sticker outline</summary>
        <label className="edit-check">
          <input
            type="checkbox"
            checked={s.sticker}
            onChange={(e) => change({ sticker: e.target.checked })}
          />
          Add an outside stroke
        </label>
        {s.sticker && (
          <>
            <label className="edit-label">
              Outline colour
              <input
                type="color"
                value={s.stickerColor}
                onChange={(e) => change({ stickerColor: e.target.value }, "stickerColor")}
              />
            </label>
            <EditSlider
              label="Outline width"
              unit="px"
              min={1}
              max={80}
              value={s.stickerWidth}
              defaultValue={decorationDefaults.stickerWidth}
              onChange={(stickerWidth) => change({ stickerWidth }, "stickerWidth")}
            />
            <EditSlider
              label="Sticker padding"
              unit="px"
              max={160}
              value={s.stickerPadding}
              defaultValue={decorationDefaults.stickerPadding}
              onChange={(stickerPadding) => change({ stickerPadding }, "stickerPadding")}
            />
            <p className="edit-note">
              The subject scales down to make room. On small outputs the border and padding shrink
              together.
            </p>
          </>
        )}
      </details>
      <details className="edit-section">
        <summary>Watermark</summary>
        <LogoControls key={id} />
      </details>
    </>
  );
}

function LogoControls() {
  const s = useWorkspace(activeSettings);
  const change = useWorkspace((state) => state.changeEdit);
  const count = useWorkspace(
    (state) => state.selectedIds.filter((id) => id !== state.activeId).length,
  );
  const batch = useWorkspace((state) => state.items.length > 1);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load(file: File) {
    const element = input.current;
    setBusy(true);
    setError("");
    try {
      const { prepareLogo } = await import("@/lib/editor/watermark");
      const watermarkPng = await prepareLogo(file);
      if (element && input.current === element) change({ watermarkPng });
    } catch (error) {
      setError(
        error instanceof Error && error.name === "Error"
          ? error.message
          : "Could not read this logo. Choose another image.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <input
        hidden
        ref={input}
        type="file"
        aria-label="Watermark file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      <div className="editor-actions">
        {s.watermarkPng && (
          <img
            className="size-10 rounded border border-line object-contain"
            alt="Current watermark"
            src={s.watermarkPng}
          />
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? "Reading…" : s.watermarkPng ? "Replace logo" : "Choose logo"}
        </Button>
        {s.watermarkPng && (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              change({ watermarkPng: null });
              setError("");
            }}
          >
            Remove logo
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="edit-note">
          {error}
        </p>
      )}
      {s.watermarkPng ? (
        <>
          <label className="edit-label">
            Logo position
            <select
              value={s.watermarkPosition}
              onChange={(e) =>
                change({ watermarkPosition: e.target.value as typeof s.watermarkPosition })
              }
            >
              {watermarkPositions.map((position) => (
                <option key={position} value={position}>
                  {position[0].toUpperCase() + position.slice(1).replace("-", " ")}
                </option>
              ))}
            </select>
          </label>
          <EditSlider
            label="Logo size"
            unit="%"
            min={5}
            max={50}
            value={s.watermarkSize}
            defaultValue={decorationDefaults.watermarkSize}
            onChange={(watermarkSize) => change({ watermarkSize }, "watermarkSize")}
          />
          {s.watermarkPosition !== "centre" && (
            <EditSlider
              label="Logo inset"
              unit="%"
              max={25}
              value={s.watermarkInset}
              defaultValue={decorationDefaults.watermarkInset}
              onChange={(watermarkInset) => change({ watermarkInset }, "watermarkInset")}
            />
          )}
          <EditSlider
            label="Logo opacity"
            unit="%"
            min={5}
            value={s.watermarkOpacity}
            defaultValue={decorationDefaults.watermarkOpacity}
            onChange={(watermarkOpacity) => change({ watermarkOpacity }, "watermarkOpacity")}
          />
          <p className="edit-note">Size and inset follow the shorter side of each output.</p>
          {batch &&
            (count ? (
              <div className="editor-actions">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => useWorkspace.getState().applyWatermark()}
                >
                  Copy logo to {count} selected
                </Button>
              </div>
            ) : (
              <p className="edit-note">Select other images in Batch to copy just the logo.</p>
            ))}
        </>
      ) : (
        <p className="edit-note">
          PNG, JPEG or WebP up to 5 MB and 4096 px per side. A reduced copy stays with the edit.
        </p>
      )}
    </>
  );
}
