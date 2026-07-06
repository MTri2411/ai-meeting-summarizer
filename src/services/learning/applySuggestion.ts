import {
  appendProfileMarkdownEntry,
  db,
  getCompanyContext,
  saveCompanyContext,
} from '../../db/database';
import type { PendingSuggestion } from '../../types';

/**
 * Áp dụng một đề xuất vào ngữ cảnh công ty (và hồ sơ thành viên nếu là
 * member_update), lưu kèm dữ liệu hoàn tác vào record pendingSuggestions.
 */
export async function applySuggestion(
  suggestion: PendingSuggestion,
  meetingTitle?: string,
): Promise<void> {
  const ctx = await getCompanyContext();
  const mdEntry =
    suggestion.type === 'member_update' && suggestion.description
      ? `${suggestion.description}: ${suggestion.content}`
      : suggestion.content;

  let prevMemberDescription: string | undefined;
  if (suggestion.type === 'member_update' && suggestion.targetMemberId) {
    const member = await db.members.get(suggestion.targetMemberId);
    if (member) {
      prevMemberDescription = member.description ?? '';
      const desc = member.description
        ? `${member.description}\n${suggestion.content}`
        : suggestion.content;
      await db.members.update(member.id, { description: desc, updatedAt: Date.now() });
    }
  }

  const before = ctx.profileMarkdown?.trim() ?? '';
  const profileMarkdown = appendProfileMarkdownEntry(ctx.profileMarkdown, mdEntry, meetingTitle);
  // Dòng thực tế đã chèn = phần chênh lệch cuối chuỗi (appendProfileMarkdownEntry
  // luôn nối vào cuối), lưu lại để gỡ chính xác khi hoàn tác.
  const appliedProfileLine = profileMarkdown.slice(before.length).replace(/^\n+/, '');

  let appliedKnowledgeLine: string | undefined;
  let accumulatedKnowledge = ctx.accumulatedKnowledge;
  if (suggestion.type !== 'member_update') {
    appliedKnowledgeLine = `- ${suggestion.content}`;
    accumulatedKnowledge = accumulatedKnowledge
      ? `${accumulatedKnowledge}\n${appliedKnowledgeLine}`
      : appliedKnowledgeLine;
  }

  await saveCompanyContext({ profileMarkdown, accumulatedKnowledge });

  await db.pendingSuggestions.update(suggestion.id, {
    status: 'accepted',
    appliedAt: Date.now(),
    appliedProfileLine,
    appliedKnowledgeLine,
    prevMemberDescription,
  });
}

/** Gỡ một dòng đã chèn khỏi văn bản (khớp cả dòng, kèm xuống dòng phía trước). */
function removeAppliedLine(text: string | undefined, line: string | undefined): string | undefined {
  if (!text || !line?.trim()) return text;
  const idx = text.lastIndexOf(line);
  if (idx === -1) return text;
  const before = text.slice(0, idx).replace(/\n+$/, '\n').replace(/\n$/, '');
  const after = text.slice(idx + line.length).replace(/^\n+/, '');
  const joined = [before, after].filter((s) => s.trim()).join('\n\n');
  return joined || undefined;
}

/**
 * Hoàn tác một đề xuất đã áp dụng: gỡ dòng đã chèn khỏi hồ sơ, khôi phục
 * mô tả thành viên và đánh dấu rejected.
 */
export async function revertSuggestion(suggestion: PendingSuggestion): Promise<void> {
  const ctx = await getCompanyContext();

  const profileMarkdown = removeAppliedLine(ctx.profileMarkdown, suggestion.appliedProfileLine);
  const accumulatedKnowledge = removeAppliedLine(
    ctx.accumulatedKnowledge,
    suggestion.appliedKnowledgeLine,
  );
  await saveCompanyContext({ profileMarkdown, accumulatedKnowledge });

  if (
    suggestion.type === 'member_update' &&
    suggestion.targetMemberId &&
    suggestion.prevMemberDescription !== undefined
  ) {
    const member = await db.members.get(suggestion.targetMemberId);
    if (member) {
      await db.members.update(member.id, {
        description: suggestion.prevMemberDescription || undefined,
        updatedAt: Date.now(),
      });
    }
  }

  await db.pendingSuggestions.update(suggestion.id, {
    status: 'rejected',
    appliedAt: undefined,
    appliedProfileLine: undefined,
    appliedKnowledgeLine: undefined,
    prevMemberDescription: undefined,
  });
}
