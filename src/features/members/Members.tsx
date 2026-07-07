import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Network,
  Plus,
  Pencil,
  Trash2,
  Briefcase,
  Building,
  Rows3,
  UserRound,
  UserPlus,
  Handshake,
  Check,
  X,
  Settings2,
} from 'lucide-react';
import {
  db,
  addDepartment,
  renameDepartment,
  deleteDepartment,
  addPosition,
  renamePosition,
  deletePosition,
  countMembersInDepartment,
} from '../../db/database';
import type { Member, MemberType } from '../../types';
import { SectionTitle } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { MemberAvatar } from '../../components/ui/MemberAvatar';
import { uid, cn } from '../../lib/utils';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import { toast } from '../../store/useToast';
import {
  OrgFieldSelect,
  OrgFieldSelectCompact,
  DepartmentSelect,
  PositionSelect,
  HONORIFICS,
  ROLES,
} from '../../components/ui/OrgFieldSelect';
import { MEMBER_TYPES, memberTypeLabel } from '../../data/orgOptions';
import { IconPicker } from '../../components/ui/IconPicker';
import { getDeptIcon } from '../../data/deptIcons';

type AddMode = 'single' | 'bulk';

const BULK_START_ROWS = 5;

const emptyForm = {
  name: '',
  honorific: '',
  memberType: 'internal' as MemberType,
  title: '',
  department: '',
  role: '',
  organization: '',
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
      memberType: 'internal' as MemberType,
      organization: '',
      description: '',
    }));
}

const typeMeta: Record<MemberType, { icon: JSX.Element; label: string; accent: string }> = {
  internal: {
    icon: <UserRound size={15} />,
    label: 'Nhân viên nội bộ',
    accent: 'text-primary-600',
  },
  guest: { icon: <UserPlus size={15} />, label: 'Khách mời', accent: 'text-accent-600' },
  partner: { icon: <Handshake size={15} />, label: 'Đối tác', accent: 'text-amber-600' },
};

// ===== Quản lý cơ cấu tổ chức (Phòng ban / Chức vụ) =====

function InlineEdit({
  value,
  onSave,
  onCancel,
  placeholder,
}: {
  value: string;
  onSave: (v: string) => void;
  onCancel: () => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <div className="flex flex-1 items-center gap-1.5">
      <input
        autoFocus
        className="input py-1 text-sm"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSave(draft.trim());
          if (e.key === 'Escape') onCancel();
        }}
      />
      <button
        type="button"
        title="Lưu"
        onClick={() => onSave(draft.trim())}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary-500 text-white hover:bg-primary-600"
      >
        <Check size={14} />
      </button>
      <button
        type="button"
        title="Hủy"
        onClick={onCancel}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function OrgStructureManager() {
  const departments = useLiveQuery(() => db.departments.orderBy('name').toArray(), []) ?? [];
  const positions = useLiveQuery(() => db.positions.toArray(), []) ?? [];

  const [newDept, setNewDept] = useState('');
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [posDrafts, setPosDrafts] = useState<Record<string, string>>({});
  const [deptToDelete, setDeptToDelete] = useState<{ id: string; name: string } | null>(null);

  const posByDept = useMemo(() => {
    const map = new Map<string, typeof positions>();
    for (const p of positions) {
      if (!map.has(p.departmentId)) map.set(p.departmentId, []);
      map.get(p.departmentId)!.push(p);
    }
    for (const list of map.values())
      list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return map;
  }, [positions]);

  const submitNewDept = async () => {
    const name = newDept.trim();
    if (!name) return;
    await addDepartment(name);
    setNewDept('');
  };

  const submitNewPos = async (deptId: string) => {
    const name = (posDrafts[deptId] ?? '').trim();
    if (!name) return;
    await addPosition(deptId, name);
    setPosDrafts((d) => ({ ...d, [deptId]: '' }));
  };

  const askDeleteDept = async (id: string, name: string) => {
    const count = await countMembersInDepartment(name);
    if (count > 0) {
      toast.warning(
        'Phòng ban đang được sử dụng',
        `${count} thành viên vẫn giữ nhãn "${name}" sau khi xóa.`,
      );
    }
    setDeptToDelete({ id, name });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Thêm phòng ban và chức vụ để thư ký chọn nhanh khi thêm thành viên. Chưa có thì hãy tạo
        mới ở đây.
      </p>

      <div className="flex items-center gap-2">
        <input
          className="input py-1.5 text-sm"
          value={newDept}
          onChange={(e) => setNewDept(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitNewDept()}
          placeholder="Tên phòng ban mới (VD: IT, Kế toán...)"
        />
        <GlowButton size="sm" icon={<Plus size={14} />} onClick={submitNewDept}>
          Phòng ban
        </GlowButton>
      </div>

      {departments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-400">
          Chưa có phòng ban nào.
        </p>
      ) : (
        <div className="space-y-3">
          {departments.map((dept) => {
            const list = posByDept.get(dept.id) ?? [];
            return (
              <div key={dept.id} className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <IconPicker
                    size="sm"
                    value={dept.icon}
                    title={`Chọn icon cho ${dept.name}`}
                    onChange={(icon) =>
                      db.departments.update(dept.id, { icon, updatedAt: Date.now() })
                    }
                  />
                  {editingDeptId === dept.id ? (
                    <InlineEdit
                      value={dept.name}
                      onSave={async (v) => {
                        if (v) await renameDepartment(dept.id, v);
                        setEditingDeptId(null);
                      }}
                      onCancel={() => setEditingDeptId(null)}
                    />
                  ) : (
                    <>
                      <span className="flex-1 font-semibold text-slate-800">{dept.name}</span>
                      <button
                        type="button"
                        title="Đổi tên phòng ban"
                        onClick={() => setEditingDeptId(dept.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        title="Xóa phòng ban"
                        onClick={() => askDeleteDept(dept.id, dept.name)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pl-6">
                  {list.map((pos) =>
                    editingPosId === pos.id ? (
                      <div key={pos.id} className="w-full max-w-xs">
                        <InlineEdit
                          value={pos.name}
                          onSave={async (v) => {
                            if (v) await renamePosition(pos.id, v);
                            setEditingPosId(null);
                          }}
                          onCancel={() => setEditingPosId(null)}
                        />
                      </div>
                    ) : (
                      <span
                        key={pos.id}
                        className="group flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 pl-2.5 pr-1 text-xs text-slate-700"
                      >
                        {pos.name}
                        <button
                          type="button"
                          title="Đổi tên chức vụ"
                          onClick={() => setEditingPosId(pos.id)}
                          className="rounded-full p-0.5 text-slate-400 hover:bg-white hover:text-primary-600"
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          type="button"
                          title="Xóa chức vụ"
                          onClick={() => deletePosition(pos.id)}
                          className="rounded-full p-0.5 text-slate-400 hover:bg-white hover:text-rose-500"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ),
                  )}

                  <div className="flex items-center gap-1">
                    <input
                      className="input h-7 w-40 py-1 text-xs"
                      value={posDrafts[dept.id] ?? ''}
                      onChange={(e) =>
                        setPosDrafts((d) => ({ ...d, [dept.id]: e.target.value }))
                      }
                      onKeyDown={(e) => e.key === 'Enter' && submitNewPos(dept.id)}
                      placeholder="+ chức vụ"
                    />
                    <button
                      type="button"
                      title="Thêm chức vụ"
                      onClick={() => submitNewPos(dept.id)}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary-500/12 text-primary-600 hover:bg-primary-500/20"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!deptToDelete}
        danger
        title="Xóa phòng ban?"
        message={
          <>
            Xóa phòng ban <b>{deptToDelete?.name}</b> và toàn bộ chức vụ của nó? Thành viên sẽ
            không bị xóa.
          </>
        }
        confirmLabel="Xóa"
        onConfirm={async () => {
          if (deptToDelete) await deleteDepartment(deptToDelete.id);
          setDeptToDelete(null);
        }}
        onCancel={() => setDeptToDelete(null)}
      />
    </div>
  );
}

// ===== Thẻ thành viên =====

function MemberCard({
  m,
  onEdit,
  onDelete,
}: {
  m: Member;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="card flex items-start justify-between gap-3 p-3.5">
      <div className="flex min-w-0 items-start gap-3">
        <MemberAvatar name={m.name} size="sm" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-slate-900">
              {formatMemberDisplayName(m)}
            </p>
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
            {m.organization && (
              <span className="inline-flex items-center gap-1">
                <Building size={12} /> {m.organization}
              </span>
            )}
          </div>
          {m.description && (
            <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{m.description}</p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          title="Sửa"
          onClick={onEdit}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <Pencil size={15} />
        </button>
        <button
          title="Xóa"
          onClick={onDelete}
          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

export function Members() {
  const members = useLiveQuery(() => db.members.orderBy('name').toArray(), []) ?? [];
  const departments = useLiveQuery(() => db.departments.toArray(), []) ?? [];
  const deptIconByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) if (d.icon) map.set(d.name, d.icon);
    return map;
  }, [departments]);
  const [open, setOpen] = useState(false);
  const [structureOpen, setStructureOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>('single');
  const [editing, setEditing] = useState<Member | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([]);
  const [toDelete, setToDelete] = useState<Member | null>(null);

  const typeOf = (m: Member): MemberType => m.memberType ?? 'internal';

  const internalByDept = useMemo(() => {
    const groups = new Map<string, Member[]>();
    for (const m of members) {
      if (typeOf(m) !== 'internal') continue;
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
      .map(([dept, list]) => {
        const byPos = new Map<string, Member[]>();
        for (const m of list) {
          const pos = m.title?.trim() || 'Khác';
          if (!byPos.has(pos)) byPos.set(pos, []);
          byPos.get(pos)!.push(m);
        }
        const positions = [...byPos.entries()]
          .sort(([a], [b]) => {
            if (a === 'Khác') return 1;
            if (b === 'Khác') return -1;
            return a.localeCompare(b, 'vi');
          })
          .map(([pos, plist]) => ({
            pos,
            list: [...plist].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
          }));
        return { dept, count: list.length, positions };
      });
  }, [members]);

  const guests = useMemo(
    () =>
      members
        .filter((m) => typeOf(m) === 'guest')
        .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    [members],
  );
  const partners = useMemo(
    () =>
      members
        .filter((m) => typeOf(m) === 'partner')
        .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    [members],
  );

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
      memberType: m.memberType ?? 'internal',
      title: m.title ?? '',
      department: m.department ?? '',
      role: m.role ?? '',
      organization: m.organization ?? '',
      description: m.description ?? '',
    });
    setAddMode('single');
    setOpen(true);
  };

  const buildMemberPatch = () => {
    const isInternal = form.memberType === 'internal';
    return {
      name: form.name.trim(),
      honorific: form.honorific.trim(),
      memberType: form.memberType,
      title: form.title.trim(),
      department: isInternal ? form.department.trim() : '',
      role: form.role.trim(),
      organization: isInternal ? '' : form.organization.trim(),
      description: form.description.trim(),
    };
  };

  const save = async () => {
    const now = Date.now();
    if (editing) {
      if (!form.name.trim()) {
        toast.warning('Thiếu thông tin', 'Vui lòng nhập tên thành viên.');
        return;
      }
      await db.members.update(editing.id, { ...buildMemberPatch(), updatedAt: now });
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
    const member: Member = {
      id: uid('mem'),
      ...buildMemberPatch(),
      createdAt: now,
      updatedAt: now,
    };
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

  const isInternal = form.memberType === 'internal';

  return (
    <div className="mx-auto max-w-5xl">
      <SectionTitle
        title="Tổ chức công ty"
        subtitle="Quản lý phòng ban, chức vụ và nhân sự dùng lại cho mọi cuộc họp"
        icon={<Network size={20} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <GlowButton
              variant="secondary"
              icon={<Settings2 size={16} />}
              onClick={() => setStructureOpen(true)}
            >
              Quản lý cơ cấu
            </GlowButton>
            <GlowButton icon={<Plus size={16} />} onClick={openNew}>
              Thêm thành viên
            </GlowButton>
          </div>
        }
      />

      {members.length === 0 ? (
        <EmptyState
          icon={<Network size={28} />}
          title="Chưa có thành viên nào"
          description="Thiết lập phòng ban, chức vụ rồi thêm nhân sự để tích chọn nhanh khi tạo cuộc họp và cung cấp ngữ cảnh cho AI."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <GlowButton
                variant="secondary"
                icon={<Settings2 size={16} />}
                onClick={() => setStructureOpen(true)}
              >
                Thiết lập cơ cấu
              </GlowButton>
              <GlowButton icon={<Plus size={16} />} onClick={openNew}>
                Thêm thành viên đầu tiên
              </GlowButton>
            </div>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Nhân viên nội bộ */}
          {internalByDept.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                {typeMeta.internal.icon}
                <span>Nhân viên nội bộ</span>
              </div>
              {internalByDept.map(({ dept, count, positions }) => {
                const DeptIcon = getDeptIcon(deptIconByName.get(dept));
                return (
                <div key={dept} className="rounded-2xl border border-slate-200 bg-white/60 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <DeptIcon size={15} className="text-primary-500" />
                    {dept}
                    <span className="text-xs font-normal text-slate-400">({count})</span>
                  </h3>
                  <div className="space-y-3">
                    {positions.map(({ pos, list }) => (
                      <div key={pos}>
                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
                          <Briefcase size={11} /> {pos}
                          <span className="normal-case text-slate-300">({list.length})</span>
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {list.map((m) => (
                            <MemberCard
                              key={m.id}
                              m={m}
                              onEdit={() => openEdit(m)}
                              onDelete={() => setToDelete(m)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                );
              })}
            </section>
          )}

          {/* Khách mời & Đối tác */}
          {([
            ['guest', guests] as const,
            ['partner', partners] as const,
          ]).map(([type, list]) =>
            list.length > 0 ? (
              <section key={type} className="space-y-3">
                <div
                  className={cn(
                    'flex items-center gap-2 text-sm font-semibold',
                    typeMeta[type].accent,
                  )}
                >
                  {typeMeta[type].icon}
                  <span>{typeMeta[type].label}</span>
                  <span className="text-xs font-normal text-slate-400">({list.length})</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {list.map((m) => (
                    <MemberCard
                      key={m.id}
                      m={m}
                      onEdit={() => openEdit(m)}
                      onDelete={() => setToDelete(m)}
                    />
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}

      {/* Modal quản lý cơ cấu */}
      <Modal
        open={structureOpen}
        onClose={() => setStructureOpen(false)}
        size="lg"
        title="Quản lý cơ cấu tổ chức"
        footer={
          <GlowButton onClick={() => setStructureOpen(false)}>Xong</GlowButton>
        }
      >
        <OrgStructureManager />
      </Modal>

      {/* Modal thêm/sửa thành viên */}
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
              Nhiều nhân viên
            </button>
          </div>
        )}

        {editing || addMode === 'single' ? (
          <div className="space-y-3">
            {/* Loại thành viên */}
            <div>
              <label className="label">Loại thành viên</label>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                {MEMBER_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setForm({ ...form, memberType: t.value })}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition',
                      form.memberType === t.value
                        ? 'bg-white text-primary-600 shadow-soft'
                        : 'text-slate-500',
                    )}
                  >
                    {typeMeta[t.value].icon}
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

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

            {isInternal ? (
              <div className="grid grid-cols-2 gap-3">
                <DepartmentSelect
                  value={form.department}
                  onChange={(department) => setForm({ ...form, department, title: '' })}
                />
                <PositionSelect
                  departmentName={form.department}
                  value={form.title}
                  onChange={(title) => setForm({ ...form, title })}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Tổ chức / Công ty</label>
                  <input
                    className="input"
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    placeholder="VD: Công ty ABC"
                  />
                </div>
                <div>
                  <label className="label">Chức vụ</label>
                  <input
                    className="input"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="VD: Giám đốc kinh doanh"
                  />
                </div>
              </div>
            )}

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
            <p className="text-xs text-slate-500">
              Thêm nhanh <strong>nhân viên nội bộ</strong>. Chỉ cột <strong>Tên</strong> là bắt
              buộc. Khách mời / đối tác vui lòng thêm ở chế độ &quot;Một người&quot;.
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                    <th className="px-2 py-2">Tên *</th>
                    <th className="px-2 py-2">Danh xưng</th>
                    <th className="px-2 py-2">Phòng ban</th>
                    <th className="px-2 py-2">Chức vụ</th>
                    <th className="px-2 py-2">Vai trò</th>
                    <th className="w-9 px-1 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {bulkRows.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100 last:border-0 align-top">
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
                        <DepartmentSelect
                          label=""
                          compact
                          value={row.department}
                          onChange={(department) => updateBulkRow(i, { department, title: '' })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <PositionSelect
                          label=""
                          compact
                          departmentName={row.department}
                          value={row.title}
                          onChange={(title) => updateBulkRow(i, { title })}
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
            Bạn có chắc muốn xóa <b>{toDelete?.name}</b>
            {toDelete ? ` (${memberTypeLabel(toDelete.memberType)})` : ''}? Thao tác này không
            thể hoàn tác.
          </>
        }
        confirmLabel="Xóa"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
