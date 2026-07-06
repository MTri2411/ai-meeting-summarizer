import type { AIProvider } from '../ai/provider';
import { getCompanyContext, saveCompanyContext, saveContextSnapshot } from '../../db/database';

/** Ngưỡng ký tự của tri thức tích lũy — vượt là AI tự cô đọng lại. */
export const KNOWLEDGE_CONSOLIDATE_THRESHOLD = 3000;

const SYSTEM_PROMPT =
  'Bạn là trợ lý quản trị tri thức doanh nghiệp. Nhiệm vụ: cô đọng các ghi chú ' +
  'tích lũy từ nhiều cuộc họp thành bản tri thức có cấu trúc, ngắn gọn, chính xác. ' +
  'TUYỆT ĐỐI không bịa đặt, không thêm thông tin ngoài ghi chú gốc.';

function buildUserPrompt(knowledge: string): string {
  return `Dưới đây là tri thức tích lũy (dạng gạch đầu dòng, có thể trùng lặp) từ các cuộc họp:

=== TRI THỨC TÍCH LŨY ===
${knowledge}
=== HẾT ===

Hãy viết lại thành bản tri thức cô đọng:
- Gộp các ý trùng hoặc gần trùng, giữ thông tin mới nhất khi mâu thuẫn.
- Nhóm theo chủ đề với tiêu đề ngắn (ví dụ: Dự án, Quyết định, Nhân sự, Số liệu, Khác) — chỉ giữ nhóm có nội dung.
- Giữ nguyên sự kiện, số liệu, tên người, mốc thời gian quan trọng.
- Mỗi ý là một gạch đầu dòng '- ', tối đa 1 câu.
- Tổng độ dài không quá 1500 ký tự.
- Trả về VĂN BẢN THUẦN (không JSON, không markdown code block), viết tiếng Việt.`;
}

/**
 * Nếu tri thức tích lũy vượt ngưỡng, chụp snapshot bản cũ rồi nhờ AI cô đọng
 * lại. Trả về true nếu đã cô đọng.
 */
export async function consolidateKnowledgeIfNeeded(
  provider: AIProvider,
  signal?: AbortSignal,
): Promise<boolean> {
  const ctx = await getCompanyContext();
  const knowledge = ctx.accumulatedKnowledge?.trim();
  if (!knowledge || knowledge.length <= KNOWLEDGE_CONSOLIDATE_THRESHOLD) return false;

  const condensed = await provider.summarizeRaw({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: buildUserPrompt(knowledge),
    signal,
    jsonMode: false,
  });

  const cleaned = condensed.trim();
  // Kết quả bất thường (rỗng hoặc phình to hơn bản gốc) thì giữ nguyên.
  if (!cleaned || cleaned.length >= knowledge.length) return false;

  await saveContextSnapshot('consolidate');
  await saveCompanyContext({ accumulatedKnowledge: cleaned });
  return true;
}
