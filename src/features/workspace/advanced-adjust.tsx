import { RotateCcw, RotateCw } from "lucide-react";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import { defaults, PRESETS, type RemovalMode, type ShadowKind } from "@/lib/editor/model";
import { ExportEstimate } from "./export-estimate";
import { EditSlider } from "./edit-slider";
import { SubjectToneControls } from "./subject-tone-controls";
import { ColorControls } from "./color-controls";
import { StylesAndVariants } from "./styles-and-variants";
import { DecorationControls } from "./decoration-controls";
import { productMargin } from "@/lib/editor/decoration-settings";
import { HistoryPanel } from "./history-panel";

const modes: readonly { value: RemovalMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "quick", label: "Quick" },
  { value: "maximum", label: "Maximum detail" },
];

/** The rarer tools, one disclosure each, most used first. */
export const AdvancedAdjust = memo(function AdvancedAdjust() {
  const settings = useWorkspace(activeSettings);
  const margin = productMargin(settings.preset);
  const change = useWorkspace((s) => s.changeEdit);
  const removalMode = useWorkspace((s) => s.removalMode);
  const showGuides = useWorkspace((s) => s.showGuides);
  const showCheckAreas = useWorkspace((s) => s.showCheckAreas);
  return (
    <div className="edit-sections">
      <details className="edit-section">
        <summary>Framing & presets</summary>
        <label className="edit-label">
          Preset
          <select
            aria-label="Export preset"
            value={settings.preset}
            onChange={(e) => {
              const preset = PRESETS.find((p) => p.value === e.target.value);
              if (preset) useWorkspace.getState().setPreset(preset.value);
            }}
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {margin && (
          <>
            <p className="edit-note">
              Cutout suggests a {margin.percent}% margin for {margin.label}. Fit centres the subject
              and resets scale and rotation.
            </p>
            <div className="editor-actions">
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={showGuides}
                onClick={() => useWorkspace.getState().setShowGuides(!showGuides)}
              >
                Show margin
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  change(
                    {
                      padding: margin.percent,
                      scale: 100,
                      rotate: 0,
                      positionX: 50,
                      positionY: 50,
                    },
                    "fit-margin",
                  )
                }
              >
                Fit to margin
              </Button>
            </div>
          </>
        )}
        {settings.preset === "trim" ? (
          <>
            <EditSlider
              label="Padding"
              unit="px"
              value={settings.trimPadding}
              max={400}
              defaultValue={24}
              onChange={(trimPadding) => change({ trimPadding }, "trimPadding")}
            />
            <p className="edit-note">
              Crops to the subject at its original scale and keeps this much room around it.
            </p>
          </>
        ) : settings.preset !== "original" ? (
          <EditSlider
            label="Padding"
            unit="%"
            value={settings.padding}
            max={40}
            defaultValue={defaults.padding}
            onChange={(padding) => change({ padding }, "padding")}
          />
        ) : (
          <p className="edit-note">
            Keeps the original frame. Scale, position or choose a preset to reframe.
          </p>
        )}
        <div className="alignment" role="group" aria-label="Align subject">
          <div className="alignment-grid">
            {[
              "top left",
              "top centre",
              "top right",
              "middle left",
              "centre",
              "middle right",
              "bottom left",
              "bottom centre",
              "bottom right",
            ].map((label, i) => {
              const positionX = (i % 3) * 50;
              const positionY = Math.floor(i / 3) * 50;
              return (
                <button
                  type="button"
                  key={label}
                  aria-label={`Align ${label}`}
                  aria-pressed={
                    settings.positionX === positionX && settings.positionY === positionY
                  }
                  onClick={() => change({ positionX, positionY })}
                />
              );
            })}
          </div>
          <div>
            <h4 className="text-[13px] font-semibold">Align subject</h4>
            <p className="edit-note">
              Snap to an edge or corner, drag directly on the canvas, or fine-tune below.
            </p>
          </div>
        </div>
        <EditSlider
          label="Horizontal position"
          unit="%"
          value={settings.positionX}
          defaultValue={50}
          onChange={(positionX) => change({ positionX }, "positionX")}
        />
        <EditSlider
          label="Vertical position"
          unit="%"
          value={settings.positionY}
          defaultValue={50}
          onChange={(positionY) => change({ positionY }, "positionY")}
        />
        <EditSlider
          label="Scale"
          unit="%"
          value={settings.scale}
          min={25}
          max={300}
          defaultValue={100}
          onChange={(scale) => change({ scale }, "scale")}
        />
        <EditSlider
          label="Rotate"
          unit="°"
          value={settings.rotate}
          min={-180}
          max={180}
          defaultValue={0}
          onChange={(rotate) => change({ rotate }, "rotate")}
        />
        <div className="editor-actions">
          <Button
            variant="secondary"
            size="icon"
            aria-label="Rotate left 90 degrees"
            title="Rotate left 90°"
            onClick={() =>
              change({
                rotate: settings.rotate < -90 ? settings.rotate + 270 : settings.rotate - 90,
              })
            }
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Rotate right 90 degrees"
            title="Rotate right 90°"
            onClick={() =>
              change({
                rotate: settings.rotate > 90 ? settings.rotate - 270 : settings.rotate + 90,
              })
            }
          >
            <RotateCw className="size-4" aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={settings.flipX}
            onClick={() => change({ flipX: !settings.flipX })}
          >
            Flip horizontal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              change({ scale: 100, rotate: 0, flipX: false, positionX: 50, positionY: 50 })
            }
          >
            Reset transform
          </Button>
        </div>
        <label className="edit-check">
          <input
            type="checkbox"
            checked={showGuides}
            onChange={(e) => useWorkspace.getState().setShowGuides(e.target.checked)}
          />
          Show centre and thirds guides
        </label>
      </details>
      <SubjectToneControls />
      <StylesAndVariants />
      <DecorationControls />
      <details className="edit-section">
        <summary>Shadow</summary>
        <label className="edit-check">
          <input
            type="checkbox"
            checked={settings.shadow}
            onChange={(e) => change({ shadow: e.target.checked })}
          />
          Add a shadow
        </label>
        {settings.shadow ? (
          <>
            <label className="edit-label">
              Kind
              <select
                aria-label="Shadow kind"
                value={settings.shadowKind}
                onChange={(e) => change({ shadowKind: e.target.value as ShadowKind })}
              >
                <option value="contact">Contact</option>
                <option value="cast">Cast</option>
                <option value="drop">Drop</option>
              </select>
            </label>
            <label className="edit-label">
              Colour
              <input
                aria-label="Shadow colour"
                type="color"
                value={settings.shadowColor}
                onChange={(e) => change({ shadowColor: e.target.value }, "shadowColor")}
              />
            </label>
            <EditSlider
              label="Shadow opacity"
              unit="%"
              value={settings.shadowOpacity}
              max={80}
              defaultValue={defaults.shadowOpacity}
              onChange={(shadowOpacity) => change({ shadowOpacity }, "shadowOpacity")}
            />
            <EditSlider
              label="Shadow softness"
              value={settings.shadowSoftness}
              min={1}
              max={30}
              defaultValue={defaults.shadowSoftness}
              onChange={(shadowSoftness) => change({ shadowSoftness }, "shadowSoftness")}
            />
            <EditSlider
              label="Shadow distance"
              value={settings.shadowDistance}
              min={-5}
              max={10}
              defaultValue={defaults.shadowDistance}
              onChange={(shadowDistance) => change({ shadowDistance }, "shadowDistance")}
            />
            {settings.shadowKind !== "contact" ? (
              <>
                <EditSlider
                  label="Direction"
                  unit="°"
                  value={settings.shadowAngle}
                  max={360}
                  defaultValue={defaults.shadowAngle}
                  onChange={(shadowAngle) => change({ shadowAngle }, "shadowAngle")}
                />
                <EditSlider
                  label="Spread"
                  value={settings.shadowSpread}
                  max={40}
                  defaultValue={defaults.shadowSpread}
                  onChange={(shadowSpread) => change({ shadowSpread }, "shadowSpread")}
                />
                {settings.shadowKind === "cast" ? (
                  <>
                    <EditSlider
                      label="Perspective"
                      value={settings.shadowPerspective}
                      max={80}
                      defaultValue={defaults.shadowPerspective}
                      onChange={(shadowPerspective) =>
                        change({ shadowPerspective }, "shadowPerspective")
                      }
                    />
                    <label className="edit-check">
                      <input
                        type="checkbox"
                        checked={settings.shadowSilhouette}
                        onChange={(e) => change({ shadowSilhouette: e.target.checked })}
                      />
                      Use subject silhouette
                    </label>
                  </>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </details>
      <ColorControls />
      <details className="edit-section">
        <summary>Edge colour</summary>
        <p className="edit-note">
          Removes the old background’s colour from the rim of the subject, for example a green
          fringe after a green wall.
        </p>
        <label className="edit-label">
          Decontaminate
          <select
            aria-label="Decontaminate edge colour"
            value={settings.decontaminate}
            onChange={(e) =>
              change({ decontaminate: e.target.value as typeof settings.decontaminate })
            }
          >
            <option value="off">Off</option>
            <option value="auto">Auto</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        {settings.decontaminate !== "off" ? (
          <>
            <EditSlider
              label="Amount"
              unit="%"
              value={settings.decontaminateAmount}
              defaultValue={defaults.decontaminateAmount}
              onChange={(decontaminateAmount) =>
                change({ decontaminateAmount }, "decontaminateAmount")
              }
            />
            <EditSlider
              label="Edge width"
              unit="px"
              value={settings.decontaminateWidth}
              min={1}
              max={24}
              defaultValue={defaults.decontaminateWidth}
              onChange={(decontaminateWidth) =>
                change({ decontaminateWidth }, "decontaminateWidth")
              }
            />
            {settings.decontaminate === "manual" ? (
              <label className="edit-label">
                Sampled background
                <input
                  aria-label="Decontaminate colour"
                  type="color"
                  value={settings.decontaminateColor ?? "#ffffff"}
                  onChange={(e) =>
                    change({ decontaminateColor: e.target.value }, "decontaminateColor")
                  }
                />
              </label>
            ) : null}
          </>
        ) : null}
      </details>
      <details className="edit-section">
        <summary>Match background</summary>
        <label className="edit-check">
          <input
            type="checkbox"
            checked={settings.matchBackground}
            onChange={(e) => change({ matchBackground: e.target.checked })}
          />
          Match subject colour to the background
        </label>
        {settings.matchBackground ? (
          <EditSlider
            label="Strength"
            unit="%"
            value={settings.matchStrength}
            defaultValue={defaults.matchStrength}
            onChange={(matchStrength) => change({ matchStrength }, "matchStrength")}
          />
        ) : null}
      </details>
      <ExportEstimate />
      <details className="edit-section">
        <summary>Removal</summary>
        <label className="edit-label">
          Detail
          <select
            aria-label="Removal detail"
            value={removalMode}
            onChange={(e) => useWorkspace.getState().setRemovalMode(e.target.value as RemovalMode)}
          >
            {modes.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </label>
        <p className="edit-note">
          Quick uses one model pass or a fast key. Auto refines small subjects. Maximum tries the
          model first on opaque images and allows more crops. Reprocess to apply your choice.
        </p>
        <div className="editor-actions">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => useWorkspace.getState().reprocessActive()}
          >
            Reprocess this image
          </Button>
        </div>
        <label className="edit-check">
          <input
            type="checkbox"
            checked={showCheckAreas}
            onChange={(e) => useWorkspace.getState().setShowCheckAreas(e.target.checked)}
          />
          Show areas to check (specks, holes, soft edges)
        </label>
      </details>
      <HistoryPanel />
    </div>
  );
});
