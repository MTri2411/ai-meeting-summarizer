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
  Department,
  Position,
} from '../types';
import { PROFILE_MARKDOWN_SEED } from '../data/companyProfileSeed';
import { DEFAULT_ORG } from '../data/orgOptions';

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
  departments!: Table<Department, string>;
  positions!: Table<Position, string>;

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
    // v5: cơ cấu tổ chức quản lý được — bảng departments & positions.
    this.version(5).stores({
      meetings: 'id, pinned, status, createdAt, datetime',
      members: 'id, name, role, department',
      companyContext: 'id',
      audioBlobs: 'meetingId',
      pendingSuggestions: 'id, meetingId, status, type, createdAt',
      settings: 'id',
      pipelineJobs: 'meetingId',
      contextSnapshots: 'id, createdAt',
      departments: 'id, name',
      positions: 'id, name, departmentId',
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

// ===== Cơ cấu tổ chức (Phòng ban / Chức vụ) =====

function orgId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Seed cơ cấu tổ chức lần đầu từ DEFAULT_ORG + giá trị đang có trong members. */
export async function ensureOrgSeed(): Promise<void> {
  const [deptCount, posCount] = await Promise.all([
    db.departments.count(),
    db.positions.count(),
  ]);
  if (deptCount > 0 || posCount > 0) return;

  const now = Date.now();
  const deptByName = new Map<string, Department>();
  const departments: Department[] = [];
  const positions: Position[] = [];

  const ensureDept = (rawName: string): Department | undefined => {
    const name = rawName.trim();
    if (!name) return undefined;
    const existing = deptByName.get(name.toLowerCase());
    if (existing) return existing;
    const dept: Department = { id: orgId('dept'), name, createdAt: now, updatedAt: now };
    deptByName.set(name.toLowerCase(), dept);
    departments.push(dept);
    return dept;
  };

  const ensurePos = (dept: Department, rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    const dup = positions.some(
      (p) => p.departmentId === dept.id && p.name.toLowerCase() === name.toLowerCase(),
    );
    if (dup) return;
    positions.push({ id: orgId('pos'), name, departmentId: dept.id, createdAt: now, updatedAt: now });
  };

  for (const entry of DEFAULT_ORG) {
    const dept = ensureDept(entry.department);
    if (dept) entry.positions.forEach((p) => ensurePos(dept, p));
  }

  // Bổ sung từ dữ liệu members đang có (nếu có).
  const members = await db.members.toArray();
  for (const m of members) {
    const dept = ensureDept(m.department ?? '');
    if (dept && m.title?.trim()) ensurePos(dept, m.title);
  }

  if (departments.length) await db.departments.bulkAdd(departments);
  if (positions.length) await db.positions.bulkAdd(positions);
}

export async function addDepartment(name: string): Promise<Department | undefined> {
  const clean = name.trim();
  if (!clean) return undefined;
  const all = await db.departments.toArray();
  const existing = all.find((d) => d.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const now = Date.now();
  const dept: Department = { id: orgId('dept'), name: clean, createdAt: now, updatedAt: now };
  await db.departments.add(dept);
  return dept;
}

/** Đổi tên phòng ban và cascade cập nhật chuỗi department trong members. */
export async function renameDepartment(id: string, name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) return;
  const dept = await db.departments.get(id);
  if (!dept || dept.name === clean) {
    if (dept) await db.departments.update(id, { name: clean, updatedAt: Date.now() });
    return;
  }
  const oldName = dept.name;
  await db.departments.update(id, { name: clean, updatedAt: Date.now() });
  const affected = await db.members.where('department').equals(oldName).toArray();
  if (affected.length) {
    await db.members.bulkPut(
      affected.map((m) => ({ ...m, department: clean, updatedAt: Date.now() })),
    );
  }
}

/** Xóa phòng ban và toàn bộ chức vụ thuộc nó. Không xóa members. */
export async function deleteDepartment(id: string): Promise<void> {
  await db.positions.where('departmentId').equals(id).delete();
  await db.departments.delete(id);
}

export async function countMembersInDepartment(name: string): Promise<number> {
  if (!name.trim()) return 0;
  return db.members.where('department').equals(name).count();
}

export async function addPosition(
  departmentId: string,
  name: string,
): Promise<Position | undefined> {
  const clean = name.trim();
  if (!clean || !departmentId) return undefined;
  const siblings = await db.positions.where('departmentId').equals(departmentId).toArray();
  const existing = siblings.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const now = Date.now();
  const pos: Position = {
    id: orgId('pos'),
    name: clean,
    departmentId,
    createdAt: now,
    updatedAt: now,
  };
  await db.positions.add(pos);
  return pos;
}

/** Đổi tên chức vụ và cascade cập nhật chuỗi title trong members cùng phòng ban. */
export async function renamePosition(id: string, name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) return;
  const pos = await db.positions.get(id);
  if (!pos) return;
  const oldName = pos.name;
  await db.positions.update(id, { name: clean, updatedAt: Date.now() });
  if (oldName === clean) return;
  const dept = await db.departments.get(pos.departmentId);
  const affected = await db.members.where('title').equals(oldName).toArray();
  const inDept = dept
    ? affected.filter((m) => (m.department ?? '') === dept.name)
    : affected;
  if (inDept.length) {
    await db.members.bulkPut(
      inDept.map((m) => ({ ...m, title: clean, updatedAt: Date.now() })),
    );
  }
}

export async function deletePosition(id: string): Promise<void> {
  await db.positions.delete(id);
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
      db.departments,
      db.positions,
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
        db.departments.clear(),
        db.positions.clear(),
      ]);
    },
  );
  await db.settings.put(DEFAULT_SETTINGS);
}
