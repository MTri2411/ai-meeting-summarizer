export function buildAudioChunkUserPrompt(
  chunkIndex: number,
  totalChunks: number,
  offsetSec: number,
  durationSec: number,
): string {
  const startMin = Math.floor(offsetSec / 60);
  const endMin = Math.ceil((offsetSec + durationSec) / 60);
  return `Đây là đoạn ${chunkIndex + 1}/${totalChunks} của cuộc họp (khoảng phút ${startMin}–${endMin}).

Nghe đoạn âm thanh và trích xuất **nội dung chính** cho biên bản cuộc họp.
Bỏ qua small talk, lặp lại, nhiễu.

Trả về DUY NHẤT JSON hợp lệ (không markdown):
{
  "topics": "Chủ đề chính (gạch đầu dòng nếu nhiều)",
  "decisions": "Quyết định / thống nhất",
  "numbers": "Số liệu, KPI, ngày tháng quan trọng",
  "actionItems": [{ "task": "", "owner": "", "deadline": "" }],
  "notes": "Điểm then chốt cho biên bản"
}

Viết tiếng Việt, súc tích, không bịa đặt.`;
}

export function buildReduceUserPrompt(partialSummaries: string): string {
  return `Dưới đây là các bản tóm tắt trung gian từ các phần của cùng một cuộc họp.

=== TÓM TẮT TRUNG GIAN ===
${partialSummaries}
=== HẾT ===

Hãy gộp thành DUY NHẤT một đối tượng JSON theo schema biên bản đầy đủ (5 mục + actionItems + suggestions) như yêu cầu trong system prompt.

Lưu ý khi gộp:
- Các đoạn thường nhắc lại cùng một chủ đề/quyết định — hãy KHỬ TRÙNG LẶP triệt để, mỗi ý chỉ giữ 1 lần với số liệu đầy đủ nhất.
- Ưu tiên kết luận/quyết định ở đoạn sau nếu mâu thuẫn với đoạn trước (nội dung sau thường là chốt cuối).
- Kết quả phải cô đọng, đủ ý chính, in vừa 1 trang A4.`;
}

export function buildIntermediateReducePrompt(partialSummaries: string, groupIndex: number): string {
  return `Gộp các tóm tắt trung gian (nhóm ${groupIndex + 1}) thành một bản tóm tắt ngắn hơn, giữ quyết định, số liệu, action items:

${partialSummaries}

Trả về JSON: { "topics", "decisions", "numbers", "actionItems", "notes" }`;
}
