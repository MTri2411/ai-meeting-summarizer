import { useEffect, useState } from 'react';
import {
  Settings as SettingsIcon,
  KeyRound,
  Eye,
  EyeOff,
  Save,
  Gauge,
  Languages,
  DatabaseZap,
  Trash2,
  Cpu,
} from 'lucide-react';
import { getSettings, saveSettings, wipeAllData } from '../../db/database';
import type { AppSettings } from '../../types';
import { GEMINI_MODELS } from '../../services/ai/factory';
import { SectionTitle, Card } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { BackupPanel } from '../backup/BackupPanel';
import { toast } from '../../store/useToast';

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  if (!settings) return null;
  const update = (patch: Partial<AppSettings>) => setSettings({ ...settings, ...patch });

  const save = async () => {
    setSaving(true);
    await saveSettings(settings);
    setSaving(false);
    toast.success('Đã lưu cài đặt');
  };

  const doWipe = async () => {
    setWiping(true);
    await wipeAllData();
    setWiping(false);
    setWipeOpen(false);
    const fresh = await getSettings();
    setSettings(fresh);
    toast.success('Đã xóa toàn bộ dữ liệu cục bộ');
  };

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle
        title="Cài đặt"
        subtitle="Cấu hình AI, sao lưu và dữ liệu cục bộ. Không có đăng nhập."
        icon={<SettingsIcon size={20} />}
        actions={
          <GlowButton icon={<Save size={16} />} onClick={save} loading={saving}>
            Lưu
          </GlowButton>
        }
      />

      <div className="space-y-4">
        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <KeyRound size={16} className="text-primary-600" /> Gemini API key
          </h3>
          <div className="space-y-3">
            <div>
              <label className="label">Gemini API key</label>
              <div className="relative">
                <input
                  className="input pr-11"
                  type={showGeminiKey ? 'text' : 'password'}
                  value={settings.geminiApiKey ?? ''}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => update({ geminiApiKey: e.target.value })}
                  placeholder="AIza..."
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  {showGeminiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                Key chỉ lưu cục bộ (IndexedDB). Lấy tại Google AI Studio.
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Cpu size={16} className="text-primary-600" /> Model
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Model Gemini</label>
              <select
                title="Model Gemini"
                className="input"
                value={settings.geminiModel ?? 'gemini-2.5-flash'}
                onChange={(e) => update({ geminiModel: e.target.value })}
              >
                {GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Gauge size={16} className="text-primary-600" /> Xử lý
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">
                <Languages size={12} className="mr-1 inline" /> Ngôn ngữ cuộc họp
              </label>
              <select
                title="Ngôn ngữ cuộc họp"
                className="input"
                value={settings.sttLanguage}
                onChange={(e) => update({ sttLanguage: e.target.value })}
              >
                <option value="vi">Tiếng Việt (vi)</option>
                <option value="en">English (en)</option>
                <option value="">Tự động phát hiện</option>
              </select>
            </div>
            <div>
              <label className="label">Chế độ</label>
              <select
                title="Chế độ"
                className="input"
                value={settings.mode}
                onChange={(e) => update({ mode: e.target.value as AppSettings['mode'] })}
              >
                <option value="accuracy">Ưu tiên độ chính xác (đoạn 12 phút)</option>
                <option value="speed">Ưu tiên tốc độ (đoạn 20 phút, ít request)</option>
              </select>
              <p className="mt-1.5 text-xs text-slate-400">
                Gemini nghe trực tiếp từng đoạn âm thanh và tạo biên bản — phù hợp cuộc họp 2–3 giờ.
              </p>
            </div>
            <div>
              <label className="label">Số request song song tối đa</label>
              <input
                title="Số request song song tối đa"
                type="number"
                min={1}
                max={8}
                className="input"
                value={settings.maxConcurrentChunks}
                onChange={(e) =>
                  update({ maxConcurrentChunks: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </div>
            <div>
              <label className="label">Nhắc sao lưu sau (ngày)</label>
              <input
                title="Nhắc sao lưu sau (ngày)"
                type="number"
                min={1}
                className="input"
                value={settings.backupReminderDays}
                onChange={(e) =>
                  update({ backupReminderDays: Math.max(1, Number(e.target.value) || 7) })
                }
              />
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <DatabaseZap size={16} className="text-primary-600" /> Sao lưu & Khôi phục
          </h3>
          <BackupPanel />
        </Card>

        <Card className="border-rose-500/20">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-rose-300">
            <Trash2 size={16} /> Vùng nguy hiểm
          </h3>
          <p className="mb-3 text-xs text-slate-400">
            Xóa toàn bộ dữ liệu cục bộ (cuộc họp, thành viên, ngữ cảnh, âm thanh...). Không thể hoàn tác.
          </p>
          <GlowButton variant="danger" icon={<Trash2 size={16} />} onClick={() => setWipeOpen(true)}>
            Xóa toàn bộ dữ liệu
          </GlowButton>
        </Card>
      </div>

      <ConfirmDialog
        open={wipeOpen}
        danger
        loading={wiping}
        title="Xóa TOÀN BỘ dữ liệu?"
        message="Mọi cuộc họp, thành viên, hồ sơ ngữ cảnh và file âm thanh sẽ bị xóa vĩnh viễn. Hãy chắc chắn bạn đã sao lưu."
        confirmLabel="Tôi hiểu, xóa hết"
        onConfirm={doWipe}
        onCancel={() => setWipeOpen(false)}
      />
    </div>
  );
}
