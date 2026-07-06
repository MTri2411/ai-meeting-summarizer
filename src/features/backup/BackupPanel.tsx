import { useRef, useState } from 'react';
import { Download, Upload, FileJson, FileArchive } from 'lucide-react';
import { GlowButton } from '../../components/ui/GlowButton';
import { Modal } from '../../components/ui/Modal';
import { exportJson, exportZip } from '../../services/backup/exportData';
import {
  applyImport,
  detectConflicts,
  readBackupFile,
  type ImportPreview,
  type MergeStrategy,
} from '../../services/backup/importData';
import { toast } from '../../store/useToast';

export function BackupPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'json' | 'zip' | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [conflicts, setConflicts] = useState(0);
  const [strategy, setStrategy] = useState<MergeStrategy>('merge');
  const [importing, setImporting] = useState(false);

  const doExportJson = async () => {
    setBusy('json');
    try {
      await exportJson();
      toast.success('Đã xuất sao lưu (JSON)');
    } catch (e: any) {
      toast.error('Xuất thất bại', e?.message);
    } finally {
      setBusy(null);
    }
  };

  const doExportZip = async () => {
    setBusy('zip');
    try {
      await exportZip();
      toast.success('Đã xuất sao lưu (ZIP kèm âm thanh)');
    } catch (e: any) {
      toast.error('Xuất thất bại', e?.message);
    } finally {
      setBusy(null);
    }
  };

  const onPickFile = async (file?: File) => {
    if (!file) return;
    try {
      const p = await readBackupFile(file);
      const c = await detectConflicts(p);
      setPreview(p);
      setConflicts(c);
      setStrategy('merge');
    } catch (e: any) {
      toast.error('Không đọc được file', e?.message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!preview) return;
    setImporting(true);
    try {
      await applyImport(preview, strategy);
      toast.success('Khôi phục thành công', 'Dữ liệu đã được nạp vào máy này.');
      setPreview(null);
    } catch (e: any) {
      toast.error('Khôi phục thất bại', e?.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <GlowButton variant="secondary" icon={<FileJson size={16} />} onClick={doExportJson} loading={busy === 'json'}>
          Xuất JSON (không kèm audio)
        </GlowButton>
        <GlowButton variant="secondary" icon={<FileArchive size={16} />} onClick={doExportZip} loading={busy === 'zip'}>
          Xuất ZIP (kèm audio)
        </GlowButton>
      </div>

      <div>
        <input
          title="Select file"
          ref={fileRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          className="hidden"
          onChange={(e) => onPickFile(e.target.files?.[0])}
        />
        <GlowButton icon={<Upload size={16} />} onClick={() => fileRef.current?.click()}>
          Nhập khôi phục từ file
        </GlowButton>
        <p className="mt-2 text-xs text-slate-400">
          API key sẽ KHÔNG bị ghi đè khi khôi phục (key chỉ lưu trên máy này).
        </p>
      </div>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title="Xác nhận khôi phục"
        footer={
          <>
            <GlowButton variant="ghost" onClick={() => setPreview(null)} disabled={importing}>
              Hủy
            </GlowButton>
            <GlowButton onClick={confirmImport} loading={importing} icon={<Download size={16} />}>
              Khôi phục
            </GlowButton>
          </>
        }
      >
        {preview && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Cuộc họp" value={preview.counts.meetings} />
              <Stat label="Thành viên" value={preview.counts.members} />
              <Stat label="Đề xuất" value={preview.counts.suggestions} />
              <Stat label="File âm thanh" value={preview.counts.audio} />
            </div>

            {conflicts > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
                Phát hiện <b>{conflicts}</b> cuộc họp trùng id với dữ liệu hiện có.
              </div>
            )}

            <div>
              <label className="label">Cách xử lý</label>
              <div className="space-y-2">
                <Choice
                  active={strategy === 'merge'}
                  title="Gộp (khuyến nghị)"
                  desc="Giữ dữ liệu hiện có, thêm mới và cập nhật bản mới hơn."
                  onClick={() => setStrategy('merge')}
                />
                <Choice
                  active={strategy === 'overwrite'}
                  title="Ghi đè"
                  desc="Xóa toàn bộ dữ liệu hiện có rồi nạp dữ liệu từ file sao lưu."
                  onClick={() => setStrategy('overwrite')}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}

function Choice({
  active,
  title,
  desc,
  onClick,
}: {
  active: boolean;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-xl border p-3 text-left transition ${
        active ? 'border-primary-400 bg-primary-50' : 'border-slate-200 hover:bg-slate-50'
      }`}
    >
      <p className="font-medium">{title}</p>
      <p className="text-xs text-slate-400">{desc}</p>
    </button>
  );
}
