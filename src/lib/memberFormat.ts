import type { Member } from '../types';

/** Tên hiển thị kèm danh xưng (Mr., Ms., …). */
export function formatMemberDisplayName(m: Member): string {
  const name = m.name.trim();
  if (!name) return '';
  return m.honorific?.trim() ? `${m.honorific.trim()} ${name}` : name;
}

/** Một dòng thành phần tham dự: Tên — Chức vụ — Phòng : … */
export function formatAttendeeLine(m: Member): string {
  const parts = [formatMemberDisplayName(m)];
  if (m.title) parts.push(m.title);
  if (m.department) parts.push(`Phòng : ${m.department}`);
  return parts.join(' — ');
}
