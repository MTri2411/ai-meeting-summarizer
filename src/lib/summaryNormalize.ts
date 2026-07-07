import type { MeetingSummary } from '../types';
import { normalizeActionItems } from './actionItems';

/** Ép giá trị bất kỳ thành chuỗi an toàn (tránh lỗi .trim trên dữ liệu AI/DB cũ). */
export function asText(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return value.map((v) => asText(v)).filter(Boolean).join('\n');
  }
  try {
    return JSON.stringify(value);
  } catch {
    return fallback;
  }
}

const emptySummary: MeetingSummary = {
  attendees: '',
  purpose: '',
  mainContent: '',
  discussion: '',
  agreements: '',
  actionItems: [],
  highlights: {},
};

/** Chuẩn hóa toàn bộ MeetingSummary trước khi hiển thị/lưu. */
export function normalizeMeetingSummary(summary?: Partial<MeetingSummary> | null): MeetingSummary {
  if (!summary) return { ...emptySummary };

  return {
    attendees: asText(summary.attendees),
    purpose: asText(summary.purpose),
    mainContent: asText(summary.mainContent),
    discussion: asText(summary.discussion),
    agreements: asText(summary.agreements),
    highlights: summary.highlights ?? {},
    actionItems: normalizeActionItems(summary.actionItems).map((a) => ({
      ...a,
      task: asText(a.task),
      owner: a.owner != null && asText(a.owner) ? asText(a.owner) : undefined,
      deadline:
        a.deadline != null && asText(a.deadline) ? asText(a.deadline) : undefined,
    })),
  };
}
