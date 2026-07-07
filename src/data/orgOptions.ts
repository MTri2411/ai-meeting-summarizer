/** Phòng ban — từ mục "Các bộ phận tham gia" trong hồ sơ Dưỡng Lão Bình Mỹ. */
export const DEPARTMENTS = [
  'Chăm sóc viên',
  'Điều dưỡng',
  'Bác sĩ',
  'Dinh dưỡng',
  'Kho',
  'Kế toán',
  'Chăm sóc khách hàng',
  'Ban Quản lý',
  'Ban Giám đốc',
  'Ban AI',
] as const;

export const ROLES = [
  'Ban Giám đốc',
  'Ban Quản lý',
  'Ban AI',
  'Thành viên',
  'Khách mời',
] as const;

export const HONORIFICS = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Prof.'] as const;

export const TITLES = [
  'Giám đốc',
  'Phó Giám đốc',
  'Trưởng phòng',
  'Phó phòng',
  'Trưởng ban',
  'Chuyên viên',
  'Điều dưỡng trưởng',
  'Bác sĩ điều trị',
  'Kế toán trưởng',
] as const;

export const OTHER_OPTION = '__other__';

/** Loại thành viên trong tổ chức. */
export const MEMBER_TYPES = [
  { value: 'internal', label: 'Nhân viên nội bộ' },
  { value: 'guest', label: 'Khách mời' },
  { value: 'partner', label: 'Đối tác' },
] as const;

export function memberTypeLabel(type?: string): string {
  return MEMBER_TYPES.find((t) => t.value === type)?.label ?? 'Nhân viên nội bộ';
}

/**
 * Cơ cấu tổ chức mặc định (Phòng ban → Chức vụ) dùng để seed lần đầu.
 * Thư ký có thể thêm/sửa/xóa sau đó.
 */
export const DEFAULT_ORG: { department: string; positions: string[] }[] = [
  { department: 'Ban Giám đốc', positions: ['Giám đốc', 'Phó Giám đốc'] },
  { department: 'Ban Quản lý', positions: ['Trưởng phòng', 'Phó phòng'] },
  {
    department: 'Kế toán',
    positions: ['Kế toán trưởng', 'Kế toán lương', 'Kế toán chi phí'],
  },
  { department: 'Điều dưỡng', positions: ['Điều dưỡng trưởng', 'Điều dưỡng'] },
  { department: 'Bác sĩ', positions: ['Bác sĩ điều trị'] },
  { department: 'Chăm sóc viên', positions: ['Chăm sóc viên'] },
  { department: 'Chăm sóc khách hàng', positions: ['Chuyên viên'] },
  { department: 'Dinh dưỡng', positions: ['Chuyên viên dinh dưỡng'] },
  { department: 'Kho', positions: ['Thủ kho'] },
  { department: 'Ban AI', positions: ['Trưởng ban', 'Chuyên viên'] },
];
