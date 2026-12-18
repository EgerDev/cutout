import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MATTE_PREVIEW_MAX } from "@/lib/editor/canvas";
import { renderCanvas, type RenderInput } from "@/lib/editor/render";
import { onLocalWorkspaceChanged } from "@/lib/editor/session-events";
import { activeSettings, type Variant } from "@/lib/editor/state";
import {
  makeStyle,
  readStyles,
  STYLES_KEY,
  STYLE_LIMIT,
  STYLE_NAME_LENGTH,
  type SavedStyle,
} from "@/lib/editor/styles";
import { useWorkspace } from "@/lib/workspace-store";
import { EditorDialog } from "./editor-dialog";
import "./styles-and-variants.css";

export function StylesAndVariants() {
  return (
    <>
      <SavedStyles />
      <Variants />
    </>
  );
}

function loadStyles() {
  try {
    const raw = localStorage.getItem(STYLES_KEY);
    try {
      return { raw, styles: readStyles(raw), error: "" };
    } catch {
      return { raw, styles: [], error: "Saved styles are damaged. Clear them to start again." };
    }
  } catch {
    return { raw: null, styles: [], error: "This browser has blocked local storage." };
  }
}

function SavedStyles() {
  const settings = useWorkspace(activeSettings);
  const count = useWorkspace((s) => s.items.length);
  const [library, setLibrary] = useState(loadStyles);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const { styles, error } = library;
  const chosen = styles.find((entry) => entry.name === selected) ?? styles[0];
  const image = settings.background.type === "image";
  const duplicate = styles.some((entry) => entry.name === name.trim());
  const full = styles.length >= STYLE_LIMIT;

  useEffect(() => {
    function refresh() {
      setLibrary(loadStyles());
      setMessage("");
      setSelected("");
    }
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === STYLES_KEY) refresh();
    };
    const unsubscribe = onLocalWorkspaceChanged((change) => {
      // The deletion receipt is published just before local settings are removed.
      if (change === "deleted") queueMicrotask(refresh);
    });
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  function update(entries: SavedStyle[], message: string) {
    try {
      if (localStorage.getItem(STYLES_KEY) !== library.raw) {
        setLibrary(loadStyles());
        setMessage("Saved styles changed in another tab. Try again.");
        return false;
      }
      const raw = entries.length ? JSON.stringify(entries) : null;
      if (raw) localStorage.setItem(STYLES_KEY, raw);
      else localStorage.removeItem(STYLES_KEY);
      setLibrary({ styles: entries, raw, error: "" });
      setMessage(message);
      return true;
    } catch {
      setMessage("Couldn’t update styles. Check this browser’s storage settings.");
      return false;
    }
  }

  function save() {
    try {
      const entry = makeStyle(name, settings);
      if (update([...styles, entry], "Style saved on this device.")) {
        setSelected(entry.name);
        setName("");
      }
    } catch {
      setMessage("These settings can’t be saved as a style.");
    }
  }

  function apply(scope: "active" | "batch") {
    if (!chosen) return;
    useWorkspace.getState().applyStyle(chosen, scope);
    setMessage(scope === "batch" ? `Style applied to all ${count} images.` : "Style applied.");
  }

  return (
    <details className="edit-section">
      <summary>Saved styles</summary>
      <p className="edit-note">
        Save subject light and colour, background and framing on this device. Each image keeps its
        own brush strokes.
      </p>
      {chosen && (
        <>
          <div className="style-row">
            <label className="edit-label">
              Saved style
              <select
                value={chosen.name}
                onChange={(event) => {
                  setSelected(event.target.value);
                  setMessage("");
                }}
              >
                {styles.map(({ name }) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <Button
              aria-label="Delete style"
              onClick={() =>
                update(
                  styles.filter((entry) => entry !== chosen),
                  "Style deleted.",
                )
              }
            >
              Delete
            </Button>
          </div>
          {chosen.settings.background.type === "blur" && chosen.settings.blurDepth && (
            <p className="edit-note">Depth-aware blur may download a 27–99 MB model.</p>
          )}
          <div className="editor-actions">
            <Button variant="secondary" onClick={() => apply("active")}>
              Apply to image
            </Button>
            {count > 1 && (
              <Button variant="secondary" onClick={() => apply("batch")}>
                Apply to all ({count})
              </Button>
            )}
          </div>
        </>
      )}
      {error ? (
        <p className="edit-note">{error}</p>
      ) : image ? (
        <p className="edit-note">
          Image backgrounds can’t be saved in styles. Choose a colour, gradient, blur or no
          background first.
        </p>
      ) : full ? (
        <p className="edit-note">
          Delete a style to save another. This device can hold {STYLE_LIMIT} styles.
        </p>
      ) : (
        <form
          className="style-row"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() && !duplicate) save();
          }}
        >
          <label className="edit-label">
            Style name
            <input
              type="text"
              autoComplete="off"
              maxLength={STYLE_NAME_LENGTH}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setMessage("");
              }}
            />
          </label>
          <Button type="submit" variant="secondary" disabled={!name.trim() || duplicate}>
            Save style
          </Button>
        </form>
      )}
      <p className="edit-note" role="status">
        {duplicate ? "That name is taken. Choose another." : message}
      </p>
      {(styles.length > 1 || (error && library.raw)) && (
        <Button
          onClick={() => {
            if (window.confirm("Delete all saved styles from this device?"))
              update([], "Styles cleared.");
          }}
        >
          Clear all styles
        </Button>
      )}
    </details>
  );
}

// The workspace can outlive the Adjust panel (for example, on a trip to the Guide).
// Retire snapshots with the result they refer to, even while the panel is unmounted.
useWorkspace.subscribe((state, previous) => {
  if (state.items === previous.items || !state.variants.length) return;
  const variants = state.variants.filter((entry) =>
    state.items.some((item) => item.id === entry.id && item.resultBlob === entry.result),
  );
  if (variants.length !== state.variants.length) useWorkspace.setState({ variants });
});

function Variants() {
  const active = useWorkspace((s) => s.items.find((item) => item.id === s.activeId));
  const variant = useWorkspace((s) => s.variants.find((entry) => entry.id === s.activeId));

  const capture = () => {
    const state = useWorkspace.getState();
    const item = state.items.find((entry) => entry.id === state.activeId);
    if (!item?.resultBlob || item.status !== "done") return;
    const snapshot = { id: item.id, result: item.resultBlob, settings: activeSettings(state) };
    useWorkspace.setState({
      variants: [...state.variants.filter((entry) => entry.id !== item.id), snapshot],
    });
  };

  return (
    <details className="edit-section">
      <summary>Variants</summary>
      <p className="edit-note">
        Keep one temporary version of this cutout while you edit. It lasts until you replace the
        cutout or close the workspace.
      </p>
      <div className="editor-actions">
        {variant && active?.resultBlob === variant.result ? (
          <CompareVariant key={variant.id} variant={variant} source={active.source} />
        ) : (
          <Button variant="secondary" disabled={!active?.resultBlob} onClick={capture}>
            Keep variant
          </Button>
        )}
      </div>
    </details>
  );
}

function CompareVariant({ variant, source }: { variant: Variant; source: File }) {
  const settings = useWorkspace(activeSettings);
  const [open, setOpen] = useState(false);
  const restore = () => {
    useWorkspace.getState().restoreVariant(variant);
    setOpen(false);
  };
  const discard = () =>
    useWorkspace.setState((s) => ({
      variants: s.variants.filter((entry) => entry !== variant),
    }));
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Compare variants
      </Button>
      <Button onClick={discard}>Discard variant</Button>
      <EditorDialog
        open={open}
        onOpenChange={setOpen}
        title="Compare variants"
        description="Restore the variant to edit it. Undo brings back your current edits."
      >
        <div className="variant-comparison">
          <VariantPreview
            label="Variant"
            source={source}
            result={variant.result}
            settings={variant.settings}
          />
          <VariantPreview
            label="Current"
            source={source}
            result={variant.result}
            settings={settings}
          />
        </div>
        <div className="editor-actions">
          <Button variant="primary" onClick={restore} disabled={settings === variant.settings}>
            Restore variant
          </Button>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Keep current
          </Button>
        </div>
      </EditorDialog>
    </>
  );
}

function VariantPreview({ label, result, source, settings }: RenderInput & { label: string }) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = frame.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let mounted: HTMLCanvasElement | undefined;
    host.textContent = "Rendering…";
    void renderCanvas(
      { result, source, settings },
      { maxSide: 960, matteMaxSide: MATTE_PREVIEW_MAX, signal },
    ).then(
      (canvas) => {
        if (signal.aborted) {
          canvas.width = canvas.height = 0;
          return;
        }
        mounted = canvas;
        host.replaceChildren(canvas);
      },
      () => {
        if (!signal.aborted) host.textContent = "Preview unavailable";
      },
    );
    return () => {
      controller.abort();
      if (mounted) mounted.width = mounted.height = 0;
      host.replaceChildren();
    };
  }, [result, source, settings]);
  return (
    <figure>
      <figcaption>{label}</figcaption>
      <div className="checker" ref={frame} />
    </figure>
  );
}
