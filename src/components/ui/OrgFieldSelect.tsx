import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, X } from 'lucide-react';
import { DEPARTMENTS, HONORIFICS, ROLES, TITLES, OTHER_OPTION } from '../../data/orgOptions';
import { db, addDepartment, addPosition } from '../../db/database';
import { cn } from '../../lib/utils';
import type { Position } from '../../types';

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
        title={label}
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
        title="Chọn giá trị"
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

// ===== Managed selects (đọc danh sách từ DB, thêm mới inline) =====

const ADD_OPTION = '__add_new__';

function ManagedSelect({
  label,
  value,
  options,
  onChange,
  onAdd,
  placeholder = 'Chọn...',
  addLabel = 'Thêm mới...',
  disabled,
  disabledHint,
  compact,
}: {
  label?: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  onAdd: (name: string) => Promise<string | undefined> | string | undefined;
  placeholder?: string;
  addLabel?: string;
  disabled?: boolean;
  disabledHint?: string;
  compact?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  // Bao gồm cả giá trị hiện tại nếu chưa nằm trong options (dữ liệu cũ).
  const merged = useMemo(() => {
    const set = new Set(options);
    if (value && !set.has(value)) return [value, ...options];
    return options;
  }, [options, value]);

  const commitAdd = async () => {
    const name = draft.trim();
    if (!name) {
      setAdding(false);
      return;
    }
    setBusy(true);
    try {
      const created = await onAdd(name);
      onChange(created ?? name);
    } finally {
      setBusy(false);
      setAdding(false);
      setDraft('');
    }
  };

  return (
    <div>
      {label && <label className="label">{label}</label>}
      {adding ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            className={cn('input', compact && 'py-1.5 text-sm')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void commitAdd();
              }
              if (e.key === 'Escape') {
                setAdding(false);
                setDraft('');
              }
            }}
            placeholder="Nhập tên mới"
            disabled={busy}
          />
          <button
            type="button"
            title="Lưu"
            onClick={() => void commitAdd()}
            disabled={busy}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-500 text-white transition hover:bg-primary-600 disabled:opacity-50"
          >
            <Check size={16} />
          </button>
          <button
            type="button"
            title="Hủy"
            onClick={() => {
              setAdding(false);
              setDraft('');
            }}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <select
          className={cn('input', compact && 'py-1.5 text-sm')}
          value={merged.includes(value) ? value : ''}
          disabled={disabled}
          title={disabled ? disabledHint ?? label ?? placeholder : label ?? placeholder}
          onChange={(e) => {
            if (e.target.value === ADD_OPTION) {
              setAdding(true);
              setDraft('');
            } else {
              onChange(e.target.value);
            }
          }}
        >
          <option value="">{disabled ? disabledHint ?? placeholder : placeholder}</option>
          {merged.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {!disabled && <option value={ADD_OPTION}>+ {addLabel}</option>}
        </select>
      )}
    </div>
  );
}

/** Chọn phòng ban từ danh sách quản lý (thêm mới inline lưu vào DB). */
export function DepartmentSelect({
  value,
  onChange,
  label = 'Phòng ban',
  placeholder = 'Chọn phòng ban',
  compact,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  compact?: boolean;
}) {
  const departments = useLiveQuery(() => db.departments.orderBy('name').toArray(), []) ?? [];
  const options = departments.map((d) => d.name);
  return (
    <ManagedSelect
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      onAdd={async (name) => {
        const dept = await addDepartment(name);
        return dept?.name;
      }}
      placeholder={placeholder}
      addLabel="Thêm phòng ban"
      compact={compact}
    />
  );
}

/** Chọn chức vụ theo phòng ban đang chọn (thêm mới inline lưu vào DB). */
export function PositionSelect({
  departmentName,
  value,
  onChange,
  label = 'Chức vụ',
  placeholder = 'Chọn chức vụ',
  compact,
}: {
  departmentName: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  compact?: boolean;
}) {
  const departments = useLiveQuery(() => db.departments.toArray(), []) ?? [];
  const dept = departments.find(
    (d) => d.name.toLowerCase() === departmentName.trim().toLowerCase(),
  );
  const positions =
    useLiveQuery<Position[]>(
      () =>
        dept
          ? db.positions.where('departmentId').equals(dept.id).sortBy('name')
          : Promise.resolve([] as Position[]),
      [dept?.id],
    ) ?? [];
  const options = positions.map((p) => p.name);
  return (
    <ManagedSelect
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      onAdd={async (name) => {
        if (!dept) return name;
        const pos = await addPosition(dept.id, name);
        return pos?.name;
      }}
      placeholder={placeholder}
      addLabel="Thêm chức vụ"
      disabled={!dept}
      disabledHint="Chọn phòng ban trước"
      compact={compact}
    />
  );
}
