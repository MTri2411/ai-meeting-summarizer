import Dexie, { type Table } from 'dexie';
import type {
  Meeting,
  Member,
  CompanyContext,
  AudioBlobRecord,
  PendingSuggestion,
  AppSettings,
  PipelineJob,
  ContextSnapshot,
} from '../types';
import { PROFILE_MARKDOWN_SEED } from '../data/companyProfileSeed';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'settings',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  sttLanguage: 'vi',
  mode: 'accuracy',
  maxConcurrentChunks: 4,
  backupReminderDays: 7,
};

class MeetingDB extends Dexie {
  meetings!: Table<Meeting, string>;
  members!: Table<Member, string>;
  companyContext!: Table<CompanyContext, string>;
  audioBlobs!: Table<AudioBlobRecord, string>;
  pendingSuggestions!: Table<PendingSuggestion, string>;
  settings!: Table<AppSettings, string>;
  pipelineJobs!: Table<PipelineJob, string>;
  contextSnapshots!: Table<ContextSnapshot, string>;

  constructor() {
    super('ai-meeting-summarizer');
    this.version(1).stores({
      meetings: 'id, pinned, status, createdAt, datetime',
      members: 'id, name, role, department',
      companyContext: 'id',
      audioBlobs: 'meetingId',
      pendingSuggestions: 'id, meetingId, status, type',
      settings: 'id',
    });
    this.version(2).stores({
      meetings: 'id, pinned, status, createdAt, datetime',
      members: 'id, name, role, department',
      companyContext: 'id',
      audioBlobs: 'meetingId',
      pendingSuggestions: 'id, meetingId, status, type',
      settings: 'id',
      pipelineJobs: 'meetingId',
      sttChunkResults: 'id, meetingId, chunkIndex',
    });
    // v3: gỡ chế độ transcript đầy đủ (OpenAI/Whisper) — xóa bảng sttChunkResults.
    this.version(3).stores({
      meetings: 'id, pinned, status, createdAt, datetime',
      members: 'id, name, role, department',
      companyContext: 'id',
      audioBlobs: 'meetingId',
      pendingSuggestions: 'id, meetingId, status, type',
      settings: 'id',
      pipelineJobs: 'meetingId',
      sttChunkResults: null,
    });
    // v4: bảng contextSnapshots — bản chụp ngữ cảnh trước khi AI cô đọng.
    this.version(4).stores({
      meetings: 'id, pinned, status, createdAt, datetime',
      members: 'id, name, role, department',
      companyContext: 'id',
      audioBlobs: 'meetingId',
      pendingSuggestions: 'id, meetingId, status, type, createdAt',
      settings: 'id',
      pipelineJobs: 'meetingId',
      contextSnapshots: 'id, createdAt',
    });
  }
}

export const db = new MeetingDB();

/** Chuẩn hóa job cũ (version 1, có thể từ chế độ full/OpenAI) sang schema mới. */
function normalizePipelineJob(raw: any): PipelineJob | undefined {
  if (!raw) return undefined;
  if (raw.version === 2) return raw as PipelineJob;
  // Job version 1 từ chế độ full (Whisper) — không còn tương thích, chạy lại từ đầu.
  if (raw.summaryOnly !== true) return undefined;
  const stageMap: Record<string, PipelineJob['stage']> = {
    preprocess: 'preprocess',
    chunk_plan: 'chunk_plan',
    stt: 'analyze',
    map: 'analyze',
    reduce: 'reduce',
    speakers: 'reduce',
    done: 'done',
  };
  return {
    meetingId: raw.meetingId,
    version: 2,
    stage: stageMap[raw.stage] ?? 'preprocess',
    useFfmpeg: raw.useFfmpeg,
    durationSec: raw.durationSec,
    chunkPlan: raw.chunkPlan ?? [],
    chunksCompleted: raw.sttCompleted ?? [],
    partialSummaries: raw.partialMapSummaries ?? {},
    lastError: raw.lastError,
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}

export async function getPipelineJob(meetingId: string): Promise<PipelineJob | undefined> {
  const raw = await db.pipelineJobs.get(meetingId);
  return normalizePipelineJob(raw);
}

export async function savePipelineJob(job: PipelineJob): Promise<void> {
  await db.pipelineJobs.put({ ...job, updatedAt: Date.now() });
}

export async function deletePipelineJob(meetingId: string): Promise<void> {
  await db.pipelineJobs.delete(meetingId);
}

// CHỈ ĐỌC: an toàn để dùng trong useLiveQuery (không ghi vào DB).
export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('settings');
  return existing ? { ...DEFAULT_SETTINGS, ...existing } : DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch, id: 'settings' as const };
  await db.settings.put(next);
  return next;
}

// CHỈ ĐỌC: an toàn để dùng trong useLiveQuery (không ghi vào DB).
export async function getCompanyContext(): Promise<CompanyContext> {
  const existing = await db.companyContext.get('company');
  return existing ?? { id: 'company', updatedAt: Date.now() };
}

export async function saveCompanyContext(
  patch: Partial<CompanyContext>,
): Promise<CompanyContext> {
  const current = await getCompanyContext();
  const next = { ...current, ...patch, id: 'company' as const, updatedAt: Date.now() };
  await db.companyContext.put(next);
  return next;
}

/** Seed hồ sơ Markdown từ file mẫu nếu chưa có trong DB. */
export async function ensureCompanyProfile(): Promise<CompanyContext> {
  const existing = await db.companyContext.get('company');
  if (!existing?.profileMarkdown?.trim()) {
    const next: CompanyContext = {
      ...(existing ?? { id: 'company', updatedAt: Date.now() }),
      id: 'company',
      profileMarkdown: PROFILE_MARKDOWN_SEED,
      updatedAt: Date.now(),
    };
    await db.companyContext.put(next);
    return next;
  }
  return existing;
}

export function appendProfileMarkdownEntry(
  current: string | undefined,
  entry: string,
  meetingTitle?: string,
): string {
  const date = new Date().toLocaleDateString('vi-VN');
  const prefix = meetingTitle ? `[${date} · ${meetingTitle}]` : `[${date}]`;
  const line = `- ${prefix} ${entry}`;
  const prev = current?.trim() ?? '';
  if (!prev) return `${line}\n\n## Cập nhật từ cuộc họp\n\n${line}`;
  return `${prev}\n\n${line}`;
}

const MAX_CONTEXT_SNAPSHOTS = 10;

/** Lưu bản chụp ngữ cảnh hiện tại (trước khi cô đọng), giữ tối đa 10 bản gần nhất. */
export async function saveContextSnapshot(
  reason: ContextSnapshot['reason'],
): Promise<ContextSnapshot> {
  const ctx = await getCompanyContext();
  const snap: ContextSnapshot = {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    reason,
    profileMarkdown: ctx.profileMarkdown,
    accumulatedKnowledge: ctx.accumulatedKnowledge,
  };
  await db.contextSnapshots.put(snap);
  const all = await db.contextSnapshots.orderBy('createdAt').reverse().toArray();
  if (all.length > MAX_CONTEXT_SNAPSHOTS) {
    await db.contextSnapshots.bulkDelete(all.slice(MAX_CONTEXT_SNAPSHOTS).map((s) => s.id));
  }
  return snap;
}

/** Khôi phục ngữ cảnh công ty từ một bản chụp. */
export async function restoreContextSnapshot(snapshotId: string): Promise<void> {
  const snap = await db.contextSnapshots.get(snapshotId);
  if (!snap) throw new Error('Không tìm thấy bản chụp ngữ cảnh.');
  await saveCompanyContext({
    profileMarkdown: snap.profileMarkdown,
    accumulatedKnowledge: snap.accumulatedKnowledge,
  });
}

/** Xóa toàn bộ dữ liệu cục bộ (giữ lại settings mặc định). */
export async function wipeAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.meetings,
      db.members,
      db.companyContext,
      db.audioBlobs,
      db.pendingSuggestions,
      db.settings,
      db.pipelineJobs,
      db.contextSnapshots,
    ],
    async () => {
      await Promise.all([
        db.meetings.clear(),
        db.members.clear(),
        db.companyContext.clear(),
        db.audioBlobs.clear(),
        db.pendingSuggestions.clear(),
        db.settings.clear(),
        db.pipelineJobs.clear(),
        db.contextSnapshots.clear(),
      ]);
    },
  );
  await db.settings.put(DEFAULT_SETTINGS);
}
