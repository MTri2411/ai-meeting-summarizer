import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Users, Plus, Pencil, Trash2, Briefcase, Building, Rows3 } from 'lucide-react';
import { db } from '../../db/database';
import type { Member } from '../../types';
import { SectionTitle } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { uid, cn } from '../../lib/utils';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import { toast } from '../../store/useToast';
import {
  OrgFieldSelect,
  OrgFieldSelectCompact,
  DEPARTMENTS,
  HONORIFICS,
  ROLES,
  TITLES,
} from '../../components/ui/OrgFieldSelect';

type AddMode = 'single' | 'bulk';

const BULK_START_ROWS = 5;

const emptyForm = {
  name: '',
  honorific: '',
  title: '',
  department: '',
  role: '',
  description: '',
};

type BulkRow = {
  name: string;
  honorific: string;
  title: string;
  department: string;
  role: string;
};

const emptyBulkRow = (): BulkRow => ({
  name: '',
  honorific: '',
  title: '',
  department: '',
  role: '',
});

function bulkRowsToMembers(rows: BulkRow[]): Omit<Member, 'id' | 'createdAt' | 'updatedAt'>[] {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => ({
      name: r.name.trim(),
      honorific: r.honorific.trim(),
      title: r.title.trim(),
      department: r.department.trim(),
      role: r.role.trim(),
      description: '',
    }));
}

export function Members() {
  const members = useLiveQuery(() => db.members.orderBy('name').toArray(), []) ?? [];
  const [open, setOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>('single');
  const [editing, setEditing] = useState<Member | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([]);
  const [toDelete, setToDelete] = useState<Member | null>(null);

  const membersByDept = useMemo(() => {
    const groups = new Map<string, Member[]>();
    for (const m of members) {
      const dept = m.department?.trim() || 'Chưa phân phòng';
      if (!groups.has(dept)) groups.set(dept, []);
      groups.get(dept)!.push(m);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => {
        if (a === 'Chưa phân phòng') return 1;
        if (b === 'Chưa phân phòng') return -1;
        return a.localeCompare(b, 'vi');
      })
      .map(([dept, list]) => ({
        dept,
        list: [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      }));
  }, [members]);

  const validBulkCount = useMemo(
    () => bulkRows.filter((r) => r.name.trim()).length,
    [bulkRows],
  );

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setBulkRows(Array.from({ length: BULK_START_ROWS }, emptyBulkRow));
    setAddMode('single');
    setOpen(true);
  };
  const openEdit = (m: Member) => {
    setEditing(m);
    setForm({
      name: m.name,
      honorific: m.honorific ?? '',
      title: m.title ?? '',
      department: m.department ?? '',
      role: m.role ?? '',
      description: m.description ?? '',
    });
    setAddMode('single');
    setOpen(true);
  };

  const save = async () => {
    const now = Date.now();
    if (editing) {
      if (!form.name.trim()) {
        toast.warning('Thiếu thông tin', 'Vui lòng nhập tên thành viên.');
        return;
      }
      await db.members.update(editing.id, { ...form, updatedAt: now });
      toast.success('Đã cập nhật thành viên');
      setOpen(false);
      return;
    }

    if (addMode === 'bulk') {
      const parsed = bulkRowsToMembers(bulkRows);
      if (parsed.length === 0) {
        toast.warning('Không có dữ liệu', 'Nhập ít nhất một tên thành viên.');
        return;
      }
      const records: Member[] = parsed.map((p) => ({
        id: uid('mem'),
        ...p,
        createdAt: now,
        updatedAt: now,
      }));
      await db.members.bulkAdd(records);
      toast.success(`Đã thêm ${records.length} thành viên`);
      setOpen(false);
      return;
    }

    if (!form.name.trim()) {
      toast.warning('Thiếu thông tin', 'Vui lòng nhập tên thành viên.');
      return;
    }
    const member: Member = { id: uid('mem'), ...form, createdAt: now, updatedAt: now };
    await db.members.add(member);
    toast.success('Đã thêm thành viên');
    setOpen(false);
  };

  const updateBulkRow = (index: number, patch: Partial<BulkRow>) =>
    setBulkRows((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const addBulkRow = () => setBulkRows((rows) => [...rows, emptyBulkRow()]);

  const removeBulkRow = (index: number) =>
    setBulkRows((rows) => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== index)));

  const confirmDelete = async () => {
    if (!toDelete) return;
    await db.members.delete(toDelete.id);
    toast.success('Đã xóa thành viên');
    setToDelete(null);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <SectionTitle
        title="Danh bạ thành viên"
        subtitle="Quản lý danh sách thành viên dùng lại cho nhiều cuộc họp"
        icon={<Users size={20} />}
        actions={
          <GlowButton icon={<Plus size={16} />} onClick={openNew}>
            Thêm thành viên
          </GlowButton>
        }
      />

      {members.length === 0 ? (
        <EmptyState
          icon={<Users size={28} />}
          title="Chưa có thành viên nào"
          description="Thêm thành viên để có thể tích chọn nhanh khi tạo cuộc họp và cung cấp ngữ cảnh cho AI."
          action={
            <GlowButton icon={<Plus size={16} />} onClick={openNew}>
              Thêm thành viên đầu tiên
            </GlowButton>
          }
        />
      ) : (
        <div className="space-y-5">
          {membersByDept.map(({ dept, list }) => (
            <section key={dept}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Building size={15} className="text-primary-500" />
                {dept}
                <span className="text-xs font-normal text-slate-400">({list.length})</span>
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {list.map((m) => (
                  <div
                    key={m.id}
                    className="card flex items-start justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-semibold text-slate-900">{formatMemberDisplayName(m)}</p>
                        {m.role && (
                          <span className="rounded-full bg-primary-500/12 px-2 py-0.5 text-[11px] text-primary-600">
                            {m.role}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                        {m.title && (
                          <span className="inline-flex items-center gap-1">
                            <Briefcase size={12} /> {m.title}
                          </span>
                        )}
                      </div>
                      {m.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">
                          {m.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        title="Sửa"
                        onClick={() => openEdit(m)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        title="Xóa"
                        onClick={() => setToDelete(m)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size={addMode === 'bulk' && !editing ? 'xl' : 'md'}
        title={editing ? 'Sửa thành viên' : 'Thêm thành viên'}
        footer={
          <>
            <GlowButton variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </GlowButton>
            <GlowButton onClick={save}>
              {editing ? 'Lưu' : addMode === 'bulk' ? 'Thêm tất cả' : 'Lưu'}
            </GlowButton>
          </>
        }
      >
        {!editing && (
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setAddMode('single')}
              className={cn(
                'rounded-lg py-2 text-sm font-medium transition',
                addMode === 'single' ? 'bg-white text-primary-600 shadow-soft' : 'text-slate-500',
              )}
            >
              Một người
            </button>
            <button
              onClick={() => {
                setAddMode('bulk');
                if (bulkRows.length === 0) {
                  setBulkRows(Array.from({ length: BULK_START_ROWS }, emptyBulkRow));
                }
              }}
              className={cn(
                'rounded-lg py-2 text-sm font-medium transition',
                addMode === 'bulk' ? 'bg-white text-primary-600 shadow-soft' : 'text-slate-500',
              )}
            >
              Nhiều người
            </button>
          </div>
        )}

        {editing || addMode === 'single' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <OrgFieldSelect
                label="Danh xưng"
                value={form.honorific}
                options={HONORIFICS}
                onChange={(honorific) => setForm({ ...form, honorific })}
                placeholder="Mr./Ms."
              />
              <div>
                <label className="label">Họ và tên *</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nguyễn Văn A"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <OrgFieldSelect
                label="Chức vụ"
                value={form.title}
                options={TITLES}
                onChange={(title) => setForm({ ...form, title })}
                placeholder="Chọn chức vụ"
              />
              <OrgFieldSelect
                label="Phòng ban"
                value={form.department}
                options={DEPARTMENTS}
                onChange={(department) => setForm({ ...form, department })}
                placeholder="Chọn phòng ban"
              />
            </div>
            <OrgFieldSelect
              label="Vai trò"
              value={form.role}
              options={ROLES}
              onChange={(role) => setForm({ ...form, role })}
              placeholder="Chọn vai trò"
            />
            <div>
              <label className="label">Mô tả</label>
              <textarea
                className="input min-h-[80px] resize-y"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Phụ trách mảng tài chính, phát biểu ngắn gọn..."
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">Chỉ cột <strong>Tên</strong> là bắt buộc.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                    <th className="px-2 py-2">Tên *</th>
                    <th className="px-2 py-2">Danh xưng</th>
                    <th className="px-2 py-2">Chức vụ</th>
                    <th className="px-2 py-2">Phòng ban</th>
                    <th className="px-2 py-2">Vai trò</th>
                    <th className="w-9 px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {bulkRows.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100 last:border-0">
                      <td className="px-2 py-1.5">
                        <input
                          className="input py-1.5 text-sm"
                          value={row.name}
                          onChange={(e) => updateBulkRow(i, { name: e.target.value })}
                          placeholder="Nguyễn Văn A"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <OrgFieldSelectCompact
                          value={row.honorific}
                          options={HONORIFICS}
                          onChange={(honorific) => updateBulkRow(i, { honorific })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <OrgFieldSelectCompact
                          value={row.title}
                          options={TITLES}
                          onChange={(title) => updateBulkRow(i, { title })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <OrgFieldSelectCompact
                          value={row.department}
                          options={DEPARTMENTS}
                          onChange={(department) => updateBulkRow(i, { department })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <OrgFieldSelectCompact
                          value={row.role}
                          options={ROLES}
                          onChange={(role) => updateBulkRow(i, { role })}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <button
                          type="button"
                          title="Xóa dòng"
                          onClick={() => removeBulkRow(i)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <GlowButton variant="ghost" size="sm" icon={<Rows3 size={14} />} onClick={addBulkRow}>
                Thêm dòng
              </GlowButton>
              {validBulkCount > 0 && (
                <p className="text-xs text-accent-600">Sẽ thêm {validBulkCount} thành viên.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        danger
        title="Xóa thành viên?"
        message={
          <>
            Bạn có chắc muốn xóa <b>{toDelete?.name}</b>? Thao tác này không thể hoàn tác.
          </>
        }
        confirmLabel="Xóa"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
