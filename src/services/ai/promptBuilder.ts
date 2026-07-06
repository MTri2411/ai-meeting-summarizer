import type { CompanyContext, Meeting, Member } from '../../types';
import { formatMemberDisplayName } from '../../lib/memberFormat';

/**
 * Ghép 4 lớp ngữ cảnh thành system prompt cho bước tóm tắt:
 *  Lớp 1 - Ngữ cảnh công ty (cố định)
 *  Lớp 2 - Hồ sơ thành viên dự họp (bán cố định)
 *  Lớp 3 - Ngữ cảnh phiên họp (tạm thời)
 *  Lớp 4 - Tri thức tích lũy (đã được thư ký duyệt)
 */
export function buildContextPrompt(
  args: {
    company: CompanyContext;
    meeting: Meeting;
    members: Member[];
  },
  opts?: { compact?: boolean },
): string {
  const { company, meeting, members } = args;
  const compact = opts?.compact ?? false;
  const memberById = new Map(members.map((m) => [m.id, m]));

  const parts: string[] = [];

  parts.push(
    compact
      ? 'Trợ lý thư ký — soạn biên bản tiếng Việt. Dùng ngữ cảnh ngắn bên dưới.'
      : 'Bạn là trợ lý thư ký chuyên nghiệp, soạn biên bản cuộc họp bằng tiếng Việt. ' +
          'Hãy sử dụng các lớp ngữ cảnh dưới đây để hiểu tổ chức và bối cảnh trao đổi.',
  );

  if (company.profileMarkdown?.trim()) {
    const maxLen = compact ? 4000 : 12000;
    const md =
      company.profileMarkdown.length > maxLen
        ? company.profileMarkdown.slice(0, maxLen) + '…'
        : company.profileMarkdown;
    parts.push(`### LỚP 1 - HỒ SƠ CÔNG TY (MARKDOWN)\n${md}`);
  } else {
    const l1: string[] = [];
    if (company.name) l1.push(`- Tên công ty: ${company.name}`);
    if (company.field) l1.push(`- Lĩnh vực: ${company.field}`);
    if (!compact && company.sites) l1.push(`- Cơ sở: ${company.sites}`);
    if (company.leadership) l1.push(`- Ban Giám đốc: ${company.leadership}`);
    if (!compact && company.keyPeople) l1.push(`- Thành viên chủ chốt: ${company.keyPeople}`);
    if (!compact && company.strategy) l1.push(`- Định hướng: ${company.strategy}`);
    if (l1.length) {
      parts.push(`### LỚP 1 - NGỮ CẢNH CÔNG TY\n${l1.join('\n')}`);
    }
  }

  const attendeeLines = meeting.attendees
    .map((a) => {
      const m = memberById.get(a.memberId);
      if (!m) return null;
      if (compact) {
        const bits = [formatMemberDisplayName(m)];
        if (m.title) bits.push(m.title);
        if (m.role) bits.push(m.role);
        return `- ${bits.join(', ')}`;
      }
      const bits = [formatMemberDisplayName(m)];
      if (m.title) bits.push(`chức vụ: ${m.title}`);
      if (m.department) bits.push(`Phòng : ${m.department}`);
      if (m.role) bits.push(`vai trò: ${m.role}`);
      if (m.description) bits.push(`mô tả: ${m.description}`);
      return `- ${bits.join(' | ')}`;
    })
    .filter(Boolean) as string[];
  if (attendeeLines.length) {
    parts.push(`### LỚP 2 - THÀNH VIÊN DỰ HỌP\n${attendeeLines.join('\n')}`);
  }

  const l3: string[] = [];
  l3.push(`- Tên cuộc họp: ${meeting.title}`);
  if (!compact && meeting.location) l3.push(`- Địa điểm: ${meeting.location}`);
  if (!compact && meeting.datetime) l3.push(`- Thời gian: ${meeting.datetime}`);
  parts.push(`### LỚP 3 - PHIÊN HỌP\n${l3.join('\n')}`);

  if (company.accumulatedKnowledge?.trim()) {
    const maxLen = compact ? 400 : 2000;
    const knowledge =
      company.accumulatedKnowledge.length > maxLen
        ? company.accumulatedKnowledge.slice(0, maxLen) + '…'
        : company.accumulatedKnowledge;
    parts.push(`### LỚP 4 - TRI THỨC TÍCH LŨY\n${knowledge}`);
  }

  parts.push(
    'KHÔNG bịa đặt thông tin không có trong nội dung cuộc họp hoặc ngữ cảnh. ' +
      'Đề xuất cập nhật hồ sơ (suggestions) nên so sánh với hồ sơ công ty hiện có và chỉ đề xuất thông tin mới, quan trọng.',
  );

  return parts.join('\n\n');
}
