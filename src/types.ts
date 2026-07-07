// ===== Domain types =====

/** Phân loại thành viên trong tổ chức. */
export type MemberType = 'internal' | 'guest' | 'partner';

export interface Member {
  id: string;
  name: string;
  honorific?: string; // danh xưng (Mr., Ms., …)
  title?: string; // chức vụ
  department?: string; // phòng ban
  role?: string; // vai trò, ví dụ "Ban Giám đốc"
  /** Loại thành viên: nội bộ / khách mời / đối tác (mặc định 'internal') */
  memberType?: MemberType;
  /** Tên công ty/tổ chức (dùng cho khách mời, đối tác) */
  organization?: string;
  description?: string; // tính cách, định hướng, phong cách phát biểu
  createdAt: number;
  updatedAt: number;
}

/** Phòng ban trong cơ cấu tổ chức công ty (danh sách quản lý được). */
export interface Department {
  id: string;
  name: string;
  /** Tên icon lucide-react đại diện trực quan cho phòng ban */
  icon?: string;
  createdAt: number;
  updatedAt: number;
}

/** Chức vụ thuộc một phòng ban cụ thể. */
export interface Position {
  id: string;
  name: string;
  departmentId: string;
  createdAt: number;
  updatedAt: number;
}

export interface CompanyContext {
  id: 'company'; // singleton
  name?: string;
  field?: string; // lĩnh vực
  sites?: string; // các cơ sở
  leadership?: string; // thông tin Ban Giám đốc
  keyPeople?: string; // thành viên chủ chốt
  strategy?: string; // định hướng chiến lược
  accumulatedKnowledge?: string; // Lớp 4 - tri thức tích lũy đã được duyệt
  /** Hồ sơ công ty dạng Markdown (nguồn chính cho Lớp 1) */
  profileMarkdown?: string;
  updatedAt: number;
}

/** Thành viên được chọn tham dự một cuộc họp cụ thể. */
export interface MeetingAttendee {
  memberId: string;
  /** mô tả bổ sung riêng cho cuộc họp này (Lớp 3) */
  sessionNote?: string;
}

export interface TranscriptSegment {
  id: string;
  start: number; // giây
  end: number; // giây
  text: string;
  /** nhãn người nói thô, ví dụ "Speaker 1" */
  speaker?: string;
  /** memberId nếu đã khớp với danh sách thành viên */
  memberId?: string;
}

export type ActionItemStatus = 'todo' | 'in_progress' | 'done';

export interface ActionItem {
  /** ID ổn định để theo dõi công việc xuyên suốt (gán khi chuẩn hóa nếu thiếu) */
  id?: string;
  task: string;
  owner?: string; // người phụ trách (text từ AI)
  deadline?: string; // thời hạn (text từ AI)
  /** Thời hạn dạng ngày ISO (yyyy-mm-dd) do thư ký chọn */
  dueDate?: string;
  /** Trạng thái theo dõi tiến độ */
  status?: ActionItemStatus;
  /** Thành viên được thư ký gán cho công việc */
  assignedMemberIds?: string[];
  /** Đánh dấu công việc quan trọng (nổi bật trong giao diện) */
  important?: boolean;
}

/** Tóm tắt theo cấu trúc bắt buộc (Mục 4.2). */
export interface MeetingSummary {
  attendees: string; // 1. Thành phần tham dự
  purpose: string; // 2. Mục đích cuộc họp
  mainContent: string; // 3. Nội dung chính
  discussion: string; // 4. Trao đổi giữa Ban Giám đốc và các thành viên
  agreements: string; // 5. Thống nhất & vấn đề cần nghiên cứu (mô tả)
  actionItems: ActionItem[]; // công việc phải làm
  /** Đánh dấu các mục quan trọng để làm nổi bật trong giao diện (không gồm attendees) */
  highlights?: Partial<Record<'purpose' | 'mainContent' | 'discussion' | 'agreements', boolean>>;
}

export type MeetingStatus = 'draft' | 'processing' | 'done' | 'error';

export type AudioSource = 'record' | 'upload';

export interface Meeting {
  id: string;
  title: string;
  datetime: string; // ISO local datetime
  location?: string;
  attendees: MeetingAttendee[];
  /** Thư ký xác nhận không có thành viên tham dự (cho phép xuất PDF) */
  noAttendees?: boolean;
  status: MeetingStatus;
  audioSource?: AudioSource;
  audioFileName?: string;
  audioMimeType?: string;
  audioDurationSec?: number;
  hasAudio: boolean; // có blob trong store audioBlobs hay không
  transcript?: TranscriptSegment[];
  summary?: MeetingSummary;
  /** số chữ ký / phần ký tên cuối biên bản */
  includeSignatures?: boolean;
  pinned: boolean;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AudioBlobRecord {
  meetingId: string;
  blob: Blob;
  mimeType: string;
  fileName?: string;
}

export type SuggestionType =
  | 'member_update'
  | 'new_knowledge'
  | 'recurring_topic'
  | 'decision';

export interface PendingSuggestion {
  id: string;
  meetingId: string;
  type: SuggestionType;
  /** mô tả đề xuất hiển thị cho người dùng */
  description: string;
  /** memberId mục tiêu nếu type = member_update */
  targetMemberId?: string;
  /** nội dung đề xuất (văn bản thêm vào hồ sơ) */
  content: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  // --- Dữ liệu hoàn tác (khi đã tự động áp dụng) ---
  /** thời điểm được áp dụng vào hồ sơ */
  appliedAt?: number;
  /** dòng markdown đã chèn vào profileMarkdown (để gỡ khi hoàn tác) */
  appliedProfileLine?: string;
  /** dòng đã chèn vào accumulatedKnowledge (để gỡ khi hoàn tác) */
  appliedKnowledgeLine?: string;
  /** mô tả thành viên trước khi cập nhật (để khôi phục khi hoàn tác) */
  prevMemberDescription?: string;
}

/** Bản chụp ngữ cảnh công ty trước khi AI cô đọng, dùng để khôi phục. */
export interface ContextSnapshot {
  id: string;
  createdAt: number;
  reason: 'consolidate' | 'manual';
  profileMarkdown?: string;
  accumulatedKnowledge?: string;
}

export type ProcessingMode = 'speed' | 'accuracy';

export interface AppSettings {
  id: 'settings'; // singleton
  /** Google AI Studio key */
  geminiApiKey?: string;
  geminiModel?: string;
  sttLanguage: string; // mặc định "vi"
  mode: ProcessingMode;
  maxConcurrentChunks: number;
  lastBackupAt?: number;
  backupReminderDays: number;
}

// ===== Pipeline / UI =====

export type StepStatus = 'pending' | 'running' | 'done' | 'error';

export interface PipelineStep {
  key: string;
  label: string;
  status: StepStatus;
  detail?: string;
  progress?: number; // 0..100 within step
  subProgress?: { current: number; total: number; label: string };
  overallProgress?: number; // 0..100 whole pipeline
}

export type PipelineStage =
  | 'preprocess'
  | 'chunk_plan'
  | 'analyze'
  | 'reduce'
  | 'done';

export interface ChunkPlanEntry {
  index: number;
  offsetSec: number;
  endSec: number;
}

export interface PipelineJobError {
  stage: PipelineStage;
  chunkIndex?: number;
  message: string;
  code?: string;
}

export interface PipelineJob {
  meetingId: string;
  version: 2;
  stage: PipelineStage;
  useFfmpeg?: boolean;
  durationSec?: number;
  chunkPlan: ChunkPlanEntry[];
  /** Các đoạn đã phân tích xong (Gemini trả kết quả). */
  chunksCompleted: number[];
  /** Tóm tắt trung gian JSON theo index đoạn. */
  partialSummaries: Record<number, string>;
  lastError?: PipelineJobError;
  updatedAt: number;
}
