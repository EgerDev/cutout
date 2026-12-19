import { TriangleAlert } from "lucide-react";
import { archiveNames, defaultPattern, zipSizes, type ZipSize } from "@/lib/editor/zip-plan";
import type { ExportFormat } from "@/lib/formats";

type Output = { id: string; name: string; size: ZipSize | null };

const labels = { square: "Square · 1:1", portrait: "Portrait · 4:5", story: "Story · 9:16" };

export function ZipOptions({
  sizes,
  onSizesChange,
  pattern,
  onPatternChange,
  format,
  all,
  selected,
  clipped,
  disabled,
  checking,
}: {
  sizes: readonly ZipSize[];
  onSizesChange: (sizes: readonly ZipSize[]) => void;
  pattern: string;
  onPatternChange: (pattern: string) => void;
  format: ExportFormat;
  all: readonly Output[];
  selected: readonly Output[];
  clipped: readonly Output[];
  disabled: boolean;
  checking: boolean;
}) {
  return (
    <>
      <fieldset className="batch-sizes" disabled={disabled}>
        <legend>Output sizes</legend>
        <div>
          {zipSizes.map((size) => (
            <label className="edit-check" key={size}>
              <input
                type="checkbox"
                checked={sizes.includes(size)}
                onChange={(event) =>
                  onSizesChange(
                    zipSizes.filter((option) =>
                      option === size ? event.target.checked : sizes.includes(option),
                    ),
                  )
                }
              />
              {labels[size]}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">
          {sizes.length
            ? "Each size fits the edited subject to a new canvas. Quality checks run separately for each size."
            : "Leave all sizes unchecked to keep each image’s current framing."}
        </p>
      </fieldset>
      {clipped.length > 0 && (
        <div role="status" className="batch-clipping">
          <TriangleAlert size={16} aria-hidden="true" />
          <div>
            <strong>Subject may be clipped or missing</strong>
            <ul>
              {clipped.map(({ id, name, size }) => (
                <li key={`${size}:${id}`}>
                  <bdi>{name}</bdi>
                  {size && ` · ${labels[size]}`}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="batch-filenames">
        <label className="edit-label">
          Filename pattern
          <input
            type="text"
            maxLength={100}
            value={pattern}
            disabled={disabled}
            placeholder={defaultPattern}
            spellCheck={false}
            onChange={(event) => onPatternChange(event.target.value)}
            aria-describedby="batch-pattern-help"
          />
        </label>
        <p className="text-xs text-muted" id="batch-pattern-help">
          Use <code>{"{name}"}</code> for the original name or <code>{"{n}"}</code> for a number
          starting at 001. Size labels and extensions are added automatically. Duplicates get a
          number.
        </p>
        {!checking && all.length > 0 && (
          <div className="batch-previews">
            <FilenamePreview label="Whole batch" names={archiveNames(all, format, pattern)} />
            {selected.length > 0 && (
              <FilenamePreview label="Selection" names={archiveNames(selected, format, pattern)} />
            )}
          </div>
        )}
      </div>
    </>
  );
}

function FilenamePreview({ label, names }: { label: string; names: string[] }) {
  return (
    <details>
      <summary>
        {label} · {names.length} {names.length === 1 ? "file" : "files"}
        <bdi>{names[0]}</bdi>
      </summary>
      <ol aria-label={`${label} filenames`}>
        {names.map((name) => (
          <li key={name}>
            <bdi>{name}</bdi>
          </li>
        ))}
      </ol>
    </details>
  );
}
