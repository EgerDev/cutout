import { useState, type PointerEvent } from "react";
import { FlipHorizontal2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { backgroundCrop } from "@/lib/editor/background-crop";
import { defaultCrop } from "@/lib/editor/model";
import { activeSettings } from "@/lib/editor/state";
import { useWorkspace } from "@/lib/workspace-store";
import { EditSlider } from "./edit-slider";

const offset = (position: number, size: number) =>
  size >= 1 ? 50 : Math.round(Math.max(0, Math.min(1, (position - size / 2) / (1 - size))) * 100);

export function BackgroundPlacement({ url, replace }: { url: string; replace: () => void }) {
  const settings = useWorkspace(activeSettings);
  const change = useWorkspace((s) => s.changeEdit);
  const aspect = useWorkspace((s) => {
    if (s.previewWidth > 0 && s.previewHeight > 0) return s.previewWidth / s.previewHeight;
    const item = s.items.find((i) => i.id === s.activeId);
    return item && item.width > 0 && item.height > 0 ? item.width / item.height : 0;
  });
  const [sourceAspect, setSourceAspect] = useState(0);
  const crop =
    Number.isFinite(sourceAspect) && sourceAspect > 0 && Number.isFinite(aspect) && aspect > 0
      ? backgroundCrop(sourceAspect, aspect, settings)
      : null;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!crop || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    change(
      {
        backgroundX: offset((e.clientX - rect.left) / rect.width, crop.width),
        backgroundY: offset((e.clientY - rect.top) / rect.height, crop.height),
      },
      "backgroundPosition",
    );
  };
  return (
    <div className="background-placement">
      <div className="flex items-center justify-between">
        <h4 className="text-[13px] font-semibold">Background image</h4>
        <Button variant="ghost" size="sm" onClick={() => change(defaultCrop)}>
          <RotateCcw aria-hidden="true" className="size-3.5" /> Reset crop
        </Button>
      </div>
      <div className="crop-well">
        <div
          className="crop-map"
          aria-hidden="true"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* synthetic pointers still drag */
            }
            move(e);
          }}
          onPointerMove={move}
        >
          <img
            src={url}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth > 0 && naturalHeight > 0)
                setSourceAspect(naturalWidth / naturalHeight);
            }}
            style={{ transform: settings.backgroundMirror ? "scaleX(-1)" : undefined }}
          />
          {crop ? (
            <span
              style={{
                left: crop.x * 100 + "%",
                top: crop.y * 100 + "%",
                width: crop.width * 100 + "%",
                height: crop.height * 100 + "%",
              }}
            />
          ) : null}
        </div>
      </div>
      <p className="edit-note">Drag to place the crop. Zoom in for more room to move.</p>
      <EditSlider
        label="Background zoom"
        min={100}
        max={300}
        unit="%"
        value={settings.backgroundZoom}
        defaultValue={defaultCrop.backgroundZoom}
        onChange={(backgroundZoom) => change({ backgroundZoom }, "backgroundZoom")}
      />
      {crop && crop.width < 1 ? (
        <EditSlider
          label="Background horizontal position"
          unit="%"
          value={settings.backgroundX}
          defaultValue={defaultCrop.backgroundX}
          onChange={(backgroundX) => change({ backgroundX }, "backgroundX")}
        />
      ) : null}
      {crop && crop.height < 1 ? (
        <EditSlider
          label="Background vertical position"
          unit="%"
          value={settings.backgroundY}
          defaultValue={defaultCrop.backgroundY}
          onChange={(backgroundY) => change({ backgroundY }, "backgroundY")}
        />
      ) : null}
      <div className="editor-actions">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={settings.backgroundMirror}
          onClick={() => change({ backgroundMirror: !settings.backgroundMirror })}
        >
          <FlipHorizontal2 className="size-4" aria-hidden="true" /> Mirror image
        </Button>
        <Button variant="secondary" size="sm" onClick={replace}>
          Replace image
        </Button>
      </div>
    </div>
  );
}
