import { useEffect, useState } from 'react';

interface Props {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

/** Whole-number input that can be cleared while typing; an empty box counts as 0. */
const NumberField = ({ value, onChange, min = 0, step = 1, disabled, ariaLabel }: Props) => {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText((current) => (Number(current || 0) === value ? current : String(value)));
  }, [value]);

  return (
    <input
      type="number"
      inputMode="numeric"
      className="field-input"
      value={text}
      min={min}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = Math.round(Number(e.target.value));
        onChange(Number.isFinite(parsed) ? parsed : 0);
      }}
    />
  );
};

export default NumberField;
