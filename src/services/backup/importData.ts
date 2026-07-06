import JSZip from 'jszip';
import { db, getSettings } from '../../db/database';
import type { BackupData } from './exportData';
import type { AudioBlobRecord } from '../../types';

export type MergeStrategy = 'merge' | 'overwrite';

export interface ImportPreview {
  data: BackupData;
  audioFiles: Map<string, AudioBlobRecord>;
  counts: { meetings: number; members: number; suggestions: number; audio: number };
}

/** Đọc file sao lưu (.json hoặc .zip) để xem trước trước khi áp dụng. */
export async function readBackupFile(file: File): Promise<ImportPreview> {
  const audioFiles = new Map<string, AudioBlobRecord>();
  let data: BackupData;

  if (file.name.endsWith('.zip') || file.type.includes('zip')) {
    const zip = await JSZip.loadAsync(file);
    const dataFile = zip.file('data.json');
    if (!dataFile) throw new Error('File ZIP không hợp lệ: thiếu data.json.');
    data = JSON.parse(await dataFile.async('string'));

    let manifest: Record<string, { mimeType: string; fileName?: string }> = {};
    const manifestFile = zip.file('audio/manifest.json');
    if (manifestFile) manifest = JSON.parse(await manifestFile.async('string'));

    const audioFolder = zip.folder('audio');
    if (audioFolder) {
      const entries: JSZip.JSZipObject[] = [];
      audioFolder.forEach((_p, entry) => {
        if (!entry.name.endsWith('manifest.json') && !entry.dir) entries.push(entry);
      });
      for (const entry of entries) {
        const base = entry.name.split('/').pop() || entry.name;
        const meetingId = base.replace(/\.[^.]+$/, '');
        const info = manifest[meetingId];
        const blob = await entry.async('blob');
        audioFiles.set(meetingId, {
          meetingId,
          blob: info ? new Blob([blob], { type: info.mimeType }) : blob,
          mimeType: info?.mimeType ?? blob.type ?? 'audio/webm',
          fileName: info?.fileName,
        });
      }
    }
  } else {
    const text = await file.text();
    data = JSON.parse(text);
  }

  if (!data || typeof data !== 'object' || !Array.isArray(data.meetings)) {
    throw new Error('File sao lưu không đúng định dạng.');
  }

  return {
    data,
    audioFiles,
    counts: {
      meetings: data.meetings.length,
      members: data.members?.length ?? 0,
      suggestions: data.pendingSuggestions?.length ?? 0,
      audio: audioFiles.size,
    },
  };
}

/** Kiểm tra trùng id với dữ liệu hiện có. */
export async function detectConflicts(preview: ImportPreview): Promise<number> {
  const ids = preview.data.meetings.map((m) => m.id);
  const existing = await db.meetings.bulkGet(ids);
  return existing.filter(Boolean).length;
}

/**
 * Áp dụng khôi phục.
 * - overwrite: xóa dữ liệu cũ rồi nạp toàn bộ.
 * - merge: gộp; với bản ghi trùng id sẽ giữ bản mới hơn (theo updatedAt).
 */
export async function applyImport(
  preview: ImportPreview,
  strategy: MergeStrategy,
): Promise<void> {
  const { data, audioFiles } = preview;

  await db.transaction(
    'rw',
    [db.meetings, db.members, db.companyContext, db.pendingSuggestions, db.audioBlobs],
    async () => {
      if (strategy === 'overwrite') {
        await Promise.all([
          db.meetings.clear(),
          db.members.clear(),
          db.pendingSuggestions.clear(),
          db.audioBlobs.clear(),
        ]);
        await db.meetings.bulkPut(data.meetings);
        await db.members.bulkPut(data.members ?? []);
        await db.pendingSuggestions.bulkPut(data.pendingSuggestions ?? []);
      } else {
        await mergeTable(db.meetings, data.meetings);
        await mergeTable(db.members, data.members ?? []);
        // suggestions: thêm nếu chưa có id
        const sug = data.pendingSuggestions ?? [];
        const existing = await db.pendingSuggestions.bulkGet(sug.map((s: any) => s.id));
        const toAdd = sug.filter((_s: any, i: number) => !existing[i]);
        if (toAdd.length) await db.pendingSuggestions.bulkPut(toAdd);
      }

      if (data.companyContext) {
        await db.companyContext.put({ ...data.companyContext, id: 'company' });
      }

      for (const [, rec] of audioFiles) {
        await db.audioBlobs.put(rec);
      }
    },
  );

  // Khôi phục settings (giữ nguyên API key hiện tại trên máy này).
  if (data.settings) {
    const current = await getSettings();
    // Bỏ các trường OpenAI cũ từ file sao lưu phiên bản trước.
    const { provider, apiKey, model, sttModel, outputMode, ...incoming } = data.settings;
    await db.settings.put({
      ...current,
      ...incoming,
      geminiApiKey: current.geminiApiKey,
      id: 'settings',
    });
  }
}

async function mergeTable(table: any, items: any[]) {
  if (!items.length) return;
  const existing = await table.bulkGet(items.map((i) => i.id));
  const toPut = items.filter((item, idx) => {
    const prev = existing[idx];
    if (!prev) return true;
    return (item.updatedAt ?? 0) >= (prev.updatedAt ?? 0);
  });
  if (toPut.length) await table.bulkPut(toPut);
}
