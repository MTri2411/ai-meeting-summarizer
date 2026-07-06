import { cn } from '../../lib/utils';

const PALETTE = [
  'bg-rose-500',
  'bg-orange-500',
  'bg-amber-500',
  'bg-emerald-500',
  'bg-teal-500',
  'bg-sky-500',
  'bg-indigo-500',
  'bg-violet-500',
  'bg-fuchsia-500',
];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function memberInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[words.length - 2][0] + words[words.length - 1][0]).toUpperCase();
}

interface MemberAvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/** Avatar chữ cái đầu, màu ổn định theo tên. */
export function MemberAvatar({ name, size = 'sm', className }: MemberAvatarProps) {
  const color = PALETTE[hashCode(name) % PALETTE.length];
  return (
    <span
      title={name}
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold text-white',
        size === 'xs' && 'h-5 w-5 text-[9px]',
        size === 'sm' && 'h-6 w-6 text-[10px]',
        size === 'md' && 'h-8 w-8 text-xs',
        color,
        className,
      )}
    >
      {memberInitials(name)}
    </span>
  );
}
