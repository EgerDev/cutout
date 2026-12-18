import { useId } from "react";
import type { LucideIcon } from "lucide-react";

/** A mode in the editor tool panel: icon, name, one-line hint and, where the editor has
 *  one, its key. The visible name is the accessible name; the hint is its description
 *  (hidden from the name, still read as the description). */
export function ModeTile({
  icon: Icon,
  label,
  hint,
  keycap,
  pressed,
  disabled,
  onClick,
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly hint: string;
  readonly keycap?: string;
  readonly pressed: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      className="mode-tile"
      aria-pressed={pressed}
      aria-describedby={hintId}
      aria-keyshortcuts={keycap}
      title={keycap ? `${label} (${keycap})` : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="mode-tile-icon" aria-hidden="true" />
      <span className="mode-tile-text">
        <span className="mode-tile-label">{label}</span>
        <span id={hintId} className="mode-tile-hint" aria-hidden="true">
          {hint}
        </span>
      </span>
      {keycap ? (
        <kbd className="mode-tile-key" aria-hidden="true">
          {keycap}
        </kbd>
      ) : null}
    </button>
  );
}

/** "Show original" over the canvas: a switch-styled toggle button. */
export function OriginalToggle({
  pressed,
  onClick,
}: {
  readonly pressed: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="original-toggle"
      aria-pressed={pressed}
      aria-label="Show original"
      onClick={onClick}
    >
      <span className="original-switch" aria-hidden="true" />
      <span className="label-full">Show original</span>
      <span className="label-short">Original</span>
    </button>
  );
}
