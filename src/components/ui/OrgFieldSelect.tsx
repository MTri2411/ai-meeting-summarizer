import { useState } from 'react';
import { DEPARTMENTS, HONORIFICS, ROLES, TITLES, OTHER_OPTION } from '../../data/orgOptions';

interface OrgFieldSelectProps {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
}

export function OrgFieldSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Chọn...',
}: OrgFieldSelectProps) {
  const isPreset = !value || options.includes(value);
  const [showOther, setShowOther] = useState(!isPreset);
  const selectValue = showOther || (value && !options.includes(value)) ? OTHER_OPTION : value;

  return (
    <div>
      <label className="label">{label}</label>
      <select
        className="input"
        value={selectValue}
        onChange={(e) => {
          if (e.target.value === OTHER_OPTION) {
            setShowOther(true);
            if (options.includes(value)) onChange('');
          } else {
            setShowOther(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value={OTHER_OPTION}>Khác...</option>
      </select>
      {(showOther || (value && !options.includes(value))) && (
        <input
          className="input mt-2 text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập giá trị khác"
        />
      )}
    </div>
  );
}

export function OrgFieldSelectCompact({
  value,
  options,
  onChange,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const isPreset = !value || options.includes(value);
  const [showOther, setShowOther] = useState(!isPreset);
  const selectValue = showOther || (value && !options.includes(value)) ? OTHER_OPTION : value;

  return (
    <div className="space-y-1">
      <select
        className="input py-1.5 text-sm"
        value={selectValue}
        onChange={(e) => {
          if (e.target.value === OTHER_OPTION) {
            setShowOther(true);
            if (options.includes(value)) onChange('');
          } else {
            setShowOther(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">—</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value={OTHER_OPTION}>Khác...</option>
      </select>
      {(showOther || (value && !options.includes(value))) && (
        <input
          className="input py-1 text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Khác"
        />
      )}
    </div>
  );
}

export { DEPARTMENTS, HONORIFICS, ROLES, TITLES };
