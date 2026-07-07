import type { MeetingSummary } from '../../types';
import type { SummaryResult } from './provider';
import { AIError } from './provider';
import { parseAiJson } from '../../lib/parseAiJson';
import { asText } from '../../lib/summaryNormalize';
import { uid } from '../../lib/utils';

export function buildSummaryUserPrompt(contentText: string): string {
  return `Dưới đây là nội dung tóm tắt trung gian của một cuộc họp.

=== NỘI DUNG CUỘC HỌP ===
${contentText}
=== HẾT ===

Hãy phân tích và trả về DUY NHẤT một đối tượng JSON hợp lệ (không kèm giải thích, không markdown) theo schema sau:

{
  "summary": {
    "attendees": "",
    "purpose": "Mục đích cuộc họp",
    "mainContent": "Nội dung chính (có thể dùng gạch đầu dòng bằng ký tự '- ')",
    "discussion": "Trao đổi giữa Ban Giám đốc và các thành viên",
    "agreements": "Thống nhất & các vấn đề cần nghiên cứu",
    "actionItems": [
      { "task": "Công việc cần làm", "owner": "Người phụ trách nếu suy ra được", "deadline": "Thời hạn nếu suy ra được" }
    ]
  },
  "suggestions": [
    {
      "type": "member_update | new_knowledge | recurring_topic | decision",
      "description": "Mô tả ngắn gọn đề xuất cập nhật hồ sơ ngữ cảnh",
      "content": "Nội dung cụ thể nên thêm vào hồ sơ Markdown",
      "targetMemberName": "Tên thành viên liên quan (nếu có)"
    }
  ]
}

Yêu cầu:
- Viết hoàn toàn bằng tiếng Việt, văn phong biên bản hành chính, trang trọng, súc tích.
- Nếu không suy ra được owner/deadline thì để chuỗi rỗng.
- suggestions có thể để mảng rỗng nếu không đủ căn cứ. KHÔNG bịa đặt thông tin.
- "attendees": LUÔN để chuỗi rỗng "" — thư ký sẽ chọn thành viên tham dự sau; KHÔNG suy đoán hay liệt kê người tham dự.
- So sánh với hồ sơ công ty trong system prompt để đề xuất cập nhật chính xác.

GIỚI HẠN ĐỘ DÀI (bắt buộc — biên bản phải in vừa 1 trang A4):
- "purpose": tối đa 2 câu ngắn.
- "mainContent": tối đa 5 gạch đầu dòng ('- '), mỗi dòng đúng 1 câu.
- "discussion": tối đa 4 gạch đầu dòng, mỗi dòng 1 câu, chỉ nêu ý kiến/trao đổi quan trọng nhất.
- "agreements": tối đa 4 gạch đầu dòng, mỗi dòng 1 câu.
- "actionItems": tối đa 8 mục, "task" viết ngắn gọn dưới 15 từ.
- Tổng toàn bộ biên bản không quá khoảng 350 từ.

QUY TẮC CHỐNG LẶP (bắt buộc):
- Mỗi thông tin chỉ xuất hiện ở ĐÚNG MỘT mục: quyết định/thống nhất chỉ ghi ở "agreements" (không nhắc lại trong "mainContent" hay "discussion"); công việc phải làm chỉ ghi ở "actionItems" (không lặp lại trong "agreements").
- Gộp các ý trùng hoặc gần trùng thành 1 dòng duy nhất, giữ số liệu quan trọng nhất.
- Bỏ small talk, câu dẫn dắt, nội dung không phục vụ biên bản.`;
}

export function parseSummaryResponse(content: string): SummaryResult {
  let json: any;
  try {
    json = parseAiJson(content, 'tóm tắt');
  } catch (e) {
    if (e instanceof AIError) throw e;
    throw new AIError('parse', 'Không đọc được kết quả tóm tắt từ AI.');
  }
  const s = json.summary ?? {};
  const summary: MeetingSummary = {
    attendees: '', // Thư ký chọn thành viên sau — không dùng nội dung AI
    purpose: asText(s.purpose),
    mainContent: asText(s.mainContent),
    discussion: asText(s.discussion),
    agreements: asText(s.agreements),
    actionItems: Array.isArray(s.actionItems)
      ? s.actionItems.map((a: any) => ({
          id: uid('act'),
          task: asText(a?.task),
          owner: asText(a?.owner),
          deadline: asText(a?.deadline),
          status: 'todo' as const,
        }))
      : [],
  };

  return {
    summary,
    suggestions: Array.isArray(json.suggestions)
      ? json.suggestions.map((x: any) => ({
          type: x.type ?? 'new_knowledge',
          description: x.description ?? '',
          content: x.content ?? '',
          targetMemberName: x.targetMemberName ?? '',
        }))
      : [],
  };
}
