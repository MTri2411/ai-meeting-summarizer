import type { ActionItem, ActionItemStatus } from '../types';
import { uid } from './utils';

export const ACTION_STATUS_ORDER: ActionItemStatus[] = ['todo', 'in_progress', 'done'];

export const ACTION_STATUS_LABEL: Record<ActionItemStatus, string> = {
  todo: 'Chưa làm',
  in_progress: 'Đang làm',
  done: 'Hoàn thành',
};

/** Gán id/status mặc định cho item cũ (dữ liệu trước khi có theo dõi tiến độ). */
export function normalizeActionItem(item: ActionItem): ActionItem {
  if (item.id && item.status) return item;
  return {
    ...item,
    id: item.id ?? uid('act'),
    status: item.status ?? 'todo',
  };
}

export function normalizeActionItems(items: ActionItem[] | undefined): ActionItem[] {
  return (items ?? []).map(normalizeActionItem);
}

export function nextStatus(status: ActionItemStatus | undefined): ActionItemStatus {
  const cur = status ?? 'todo';
  const i = ACTION_STATUS_ORDER.indexOf(cur);
  return ACTION_STATUS_ORDER[(i + 1) % ACTION_STATUS_ORDER.length];
}

/** Quá hạn nếu có dueDate trước hôm nay và chưa hoàn thành. */
export function isOverdue(item: ActionItem): boolean {
  if (!item.dueDate || item.status === 'done') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(item.dueDate + 'T00:00:00');
  return due.getTime() < today.getTime();
}
