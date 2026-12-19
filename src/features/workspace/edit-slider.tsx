/** One slider row for every tool: label, live value with its unit, then the range. */
export function EditSlider({
  label,
  value,
  min = 0,
  max = 100,
  unit,
  step = 1,
  defaultValue,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** Shown after the value and read out with it, e.g. "px", "%", "°". */
  readonly unit?: string;
  /** Double-clicking the row or range resets to this value when provided. */
  readonly defaultValue?: number;
  readonly onChange: (value: number) => void;
}) {
  const text = unit ? `${value}${unit === "%" || unit === "°" ? "" : " "}${unit}` : String(value);
  const reset =
    defaultValue !== undefined && value !== defaultValue ? () => onChange(defaultValue) : undefined;
  return (
    <label
      className="edit-slider"
      title={reset ? `Double-click to reset to ${defaultValue}` : undefined}
      onDoubleClick={reset}
    >
      <span>
        {label}
        <output>{text}</output>
      </span>
      <input
        aria-label={label}
        aria-valuetext={text}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
