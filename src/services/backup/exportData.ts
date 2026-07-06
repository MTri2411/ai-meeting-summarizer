import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { db, getCompanyContext, getSettings } from '../../db/database';

export const BACKUP_VERSION = 1;

export interface BackupData {
  version: number;
  exportedAt: number;
  meetings: any[];
  members: any[];
  companyContext: any;
  pendingSuggestions: any[];
  /** settings KHÔNG kèm geminiApiKey để tránh lộ khóa khi chia sẻ file sao lưu */
  settings: any;
}

async function collectData(): Promise<BackupData> {
  const [meetings, members, companyContext, pendingSuggestions, settings] =
    await Promise.all([
      db.meetings.toArray(),
      db.members.toArray(),
      getCompanyContext(),
      db.pendingSuggestions.toArray(),
      getSettings(),
    ]);
  const { geminiApiKey: _omitGemini, ...safeSettings } = settings;
  return {
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    meetings,
    members,
    companyContext,
    pendingSuggestions,
    settings: safeSettings,
  };
}

function timestamp(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** Xuất sao lưu JSON (không kèm audio). */
export async function exportJson(): Promise<void> {
  const data = await collectData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  saveAs(blob, `bienban_backup_${timestamp()}.json`);
  await markBackedUp();
}

/** Xuất sao lưu ZIP kèm file âm thanh gốc. */
export async function exportZip(): Promise<void> {
  const data = await collectData();
  const zip = new JSZip();
  zip.file('data.json', JSON.stringify(data, null, 2));

  const audioFolder = zip.folder('audio');
  const audioRecords = await db.audioBlobs.toArray();
  const manifest: Record<string, { mimeType: string; fileName?: string }> = {};
  for (const rec of audioRecords) {
    const ext = (rec.mimeType.split('/')[1] || 'webm').split(';')[0];
    const name = `${rec.meetingId}.${ext}`;
    audioFolder?.file(name, rec.blob);
    manifest[rec.meetingId] = { mimeType: rec.mimeType, fileName: rec.fileName };
  }
  zip.file('audio/manifest.json', JSON.stringify(manifest, null, 2));

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  saveAs(blob, `bienban_backup_${timestamp()}.zip`);
  await markBackedUp();
}

async function markBackedUp() {
  const current = await getSettings();
  await db.settings.put({ ...current, lastBackupAt: Date.now() });
}
