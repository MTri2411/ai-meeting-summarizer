import {
  Building2,
  Stethoscope,
  HeartPulse,
  Pill,
  Utensils,
  Package,
  Calculator,
  Headphones,
  Briefcase,
  ShieldCheck,
  Bot,
  Users,
  UserRound,
  HandHeart,
  ClipboardList,
  Wallet,
  Truck,
  Wrench,
  Phone,
  Home,
  Cross,
  Baby,
  Leaf,
  Star,
  type LucideIcon,
} from 'lucide-react';

/**
 * Thư viện icon cho phòng ban — chọn từ lucide-react.
 * `value` là tên icon lưu vào DB, `label` hiển thị gợi ý cho người dùng.
 */
export interface DeptIconOption {
  value: string;
  label: string;
  Icon: LucideIcon;
}

export const DEPT_ICONS: DeptIconOption[] = [
  { value: 'Building2', label: 'Tòa nhà', Icon: Building2 },
  { value: 'Stethoscope', label: 'Ống nghe (Bác sĩ)', Icon: Stethoscope },
  { value: 'HeartPulse', label: 'Nhịp tim (Điều dưỡng)', Icon: HeartPulse },
  { value: 'Cross', label: 'Chữ thập (Y tế)', Icon: Cross },
  { value: 'Pill', label: 'Viên thuốc (Dược)', Icon: Pill },
  { value: 'HandHeart', label: 'Chăm sóc', Icon: HandHeart },
  { value: 'UserRound', label: 'Người', Icon: UserRound },
  { value: 'Baby', label: 'Chăm sóc đặc biệt', Icon: Baby },
  { value: 'Utensils', label: 'Dao nĩa (Dinh dưỡng)', Icon: Utensils },
  { value: 'Leaf', label: 'Lá (Dinh dưỡng)', Icon: Leaf },
  { value: 'Package', label: 'Thùng hàng (Kho)', Icon: Package },
  { value: 'Truck', label: 'Xe tải (Vận chuyển)', Icon: Truck },
  { value: 'Calculator', label: 'Máy tính (Kế toán)', Icon: Calculator },
  { value: 'Wallet', label: 'Ví (Tài chính)', Icon: Wallet },
  { value: 'Headphones', label: 'Tai nghe (CSKH)', Icon: Headphones },
  { value: 'Phone', label: 'Điện thoại', Icon: Phone },
  { value: 'Briefcase', label: 'Cặp (Quản lý)', Icon: Briefcase },
  { value: 'ClipboardList', label: 'Bảng kê (Hành chính)', Icon: ClipboardList },
  { value: 'ShieldCheck', label: 'Khiên (Ban Giám đốc)', Icon: ShieldCheck },
  { value: 'Bot', label: 'Robot (Ban AI)', Icon: Bot },
  { value: 'Wrench', label: 'Cờ lê (Kỹ thuật)', Icon: Wrench },
  { value: 'Users', label: 'Nhóm', Icon: Users },
  { value: 'Home', label: 'Nhà', Icon: Home },
  { value: 'Star', label: 'Sao', Icon: Star },
];

const ICON_BY_NAME = new Map(DEPT_ICONS.map((o) => [o.value, o.Icon]));

/** Trả về component icon theo tên đã lưu; mặc định Building2 nếu không có. */
export function getDeptIcon(name?: string): LucideIcon {
  if (name && ICON_BY_NAME.has(name)) return ICON_BY_NAME.get(name)!;
  return Building2;
}
