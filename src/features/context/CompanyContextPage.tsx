import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Building2, Save, Sparkles, History, Undo2, RotateCcw, Pencil, Eye } from 'lucide-react';
import {
  db,
  ensureCompanyProfile,
  getCompanyContext,
  restoreContextSnapshot,
  saveCompanyContext,
} from '../../db/database';
import { revertSuggestion } from '../../services/learning/applySuggestion';
import type { CompanyContext, PendingSuggestion } from '../../types';
import { SectionTitle, Card } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Markdown } from '../../components/ui/Markdown';
import { toast } from '../../store/useToast';
import { formatDateTime } from '../../lib/utils';

export function CompanyContextPage() {
  const [ctx, setCtx] = useState<CompanyContext | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);

  useEffect(() => {
    ensureCompanyProfile().then(setCtx);
  }, []);

  const appliedSuggestions =
    useLiveQuery(
      () =>
        db.pendingSuggestions
          .where('status')
          .equals('accepted')
          .reverse()
          .sortBy('createdAt')
          .then((list) => list.reverse().slice(0, 30)),
      [],
    ) ?? [];

  const meetings = useLiveQuery(() => db.meetings.toArray(), []) ?? [];
  const meetingTitleById = new Map(meetings.map((m) => [m.id, m.title]));

  const snapshots =
    useLiveQuery(() => db.contextSnapshots.orderBy('createdAt').reverse().toArray(), []) ?? [];

  if (!ctx) return null;

  const reloadCtx = async () => setCtx(await getCompanyContext());

  const save = async () => {
    setSaving(true);
    await saveCompanyContext({ profileMarkdown: ctx.profileMarkdown });
    setSaving(false);
    setEditingProfile(false);
    toast.success('Đã lưu hồ sơ ngữ cảnh công ty');
  };

  const revert = async (s: PendingSuggestion) => {
    try {
      await revertSuggestion(s);
      await reloadCtx();
      toast.success('Đã hoàn tác', 'Nội dung đã được gỡ khỏi ngữ cảnh công ty.');
    } catch (e: any) {
      toast.error('Không thể hoàn tác', e?.message);
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget) return;
    try {
      await restoreContextSnapshot(restoreTarget);
      await reloadCtx();
      toast.success('Đã khôi phục ngữ cảnh từ bản chụp');
    } catch (e: any) {
      toast.error('Không thể khôi phục', e?.message);
    }
    setRestoreTarget(null);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle
        title="Hồ sơ ngữ cảnh công ty"
        subtitle="Hồ sơ giúp AI hiểu tổ chức; sau mỗi cuộc họp AI tự tích lũy thêm ngữ cảnh (Lớp 1)"
        icon={<Building2 size={20} />}
        actions={
          editingProfile ? (
            <div className="flex gap-2">
              <GlowButton
                variant="ghost"
                icon={<Eye size={16} />}
                onClick={async () => {
                  await reloadCtx();
                  setEditingProfile(false);
                }}
              >
                Hủy
              </GlowButton>
              <GlowButton icon={<Save size={16} />} onClick={save} loading={saving}>
                Lưu
              </GlowButton>
            </div>
          ) : (
            <GlowButton
              variant="secondary"
              icon={<Pencil size={16} />}
              onClick={() => setEditingProfile(true)}
            >
              Chỉnh sửa
            </GlowButton>
          )
        }
      />

      <Card className="space-y-3">
        <p className="text-xs text-slate-500">
          Sau mỗi cuộc họp, AI tự động bổ sung thông tin mới vào hồ sơ này (có thể hoàn tác
          trong phần Lịch sử bên dưới).
          {!editingProfile && ' Bấm “Chỉnh sửa” để soạn trực tiếp dạng Markdown.'}
        </p>
        {editingProfile ? (
          <textarea
            className="input min-h-[480px] resize-y font-mono text-sm leading-relaxed"
            value={ctx.profileMarkdown ?? ''}
            onChange={(e) => setCtx({ ...ctx, profileMarkdown: e.target.value })}
            placeholder="Nhập hồ sơ công ty dạng Markdown..."
          />
        ) : ctx.profileMarkdown?.trim() ? (
          <div className="max-h-[520px] overflow-y-auto rounded-xl border border-slate-100 bg-white p-4">
            <Markdown content={ctx.profileMarkdown} />
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
            Chưa có hồ sơ công ty. Bấm “Chỉnh sửa” để thêm nội dung.
          </p>
        )}
      </Card>

      <Card className="mt-4">
        <div className="mb-2 flex items-center gap-2 text-primary-600">
          <Sparkles size={16} />
          <h3 className="text-sm font-semibold">Tri thức tích lũy bổ sung (Lớp 4)</h3>
        </div>
        <p className="mb-2 text-xs text-slate-400">
          Ghi chú do AI tích lũy tự động sau mỗi cuộc họp. Khi phần này dài quá ngưỡng, AI
          sẽ tự cô đọng lại (bản cũ được lưu để khôi phục bên dưới).
        </p>
        <textarea
          className="input min-h-[100px] resize-y"
          value={ctx.accumulatedKnowledge ?? ''}
          onChange={(e) => setCtx({ ...ctx, accumulatedKnowledge: e.target.value })}
          onBlur={() => saveCompanyContext({ accumulatedKnowledge: ctx.accumulatedKnowledge })}
          placeholder="Ghi chú bổ sung nếu cần..."
        />
      </Card>

      <Card className="mt-4">
        <div className="mb-2 flex items-center gap-2 text-primary-600">
          <History size={16} />
          <h3 className="text-sm font-semibold">Lịch sử cập nhật từ cuộc họp</h3>
        </div>
        {appliedSuggestions.length === 0 ? (
          <p className="text-xs text-slate-400">
            Chưa có cập nhật nào. Sau khi AI xử lý cuộc họp, các nội dung được tích lũy sẽ
            liệt kê tại đây.
          </p>
        ) : (
          <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
            {appliedSuggestions.map((s) => (
              <div
                key={s.id}
                className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-700">{s.description}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{s.content}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {meetingTitleById.get(s.meetingId) ?? 'Cuộc họp đã xóa'}
                    {s.appliedAt ? ` · ${formatDateTime(new Date(s.appliedAt).toISOString())}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revert(s)}
                  title="Hoàn tác — gỡ nội dung này khỏi hồ sơ"
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-500 hover:ring-rose-200"
                >
                  <Undo2 size={12} />
                  Hoàn tác
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {snapshots.length > 0 && (
        <Card className="mt-4">
          <div className="mb-2 flex items-center gap-2 text-primary-600">
            <RotateCcw size={16} />
            <h3 className="text-sm font-semibold">Bản chụp ngữ cảnh (trước khi AI cô đọng)</h3>
          </div>
          <div className="space-y-2">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-700">
                    {snap.reason === 'consolidate' ? 'Trước khi AI cô đọng' : 'Lưu thủ công'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatDateTime(new Date(snap.createdAt).toISOString())}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRestoreTarget(snap.id)}
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200 transition hover:bg-primary-50 hover:text-primary-600 hover:ring-primary-200"
                >
                  <RotateCcw size={12} />
                  Khôi phục
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!restoreTarget}
        title="Khôi phục ngữ cảnh?"
        message="Hồ sơ Markdown và tri thức tích lũy hiện tại sẽ được thay bằng nội dung trong bản chụp này."
        confirmLabel="Khôi phục"
        onConfirm={confirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
