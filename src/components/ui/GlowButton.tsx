import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/utils';
import type { ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface Props extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  loading?: boolean;
  children?: ReactNode;
}

const base =
  'relative inline-flex items-center justify-center gap-2 rounded-xl font-medium select-none ' +
  'transition-colors disabled:opacity-50 disabled:cursor-not-allowed overflow-hidden';

const sizes: Record<Size, string> = {
  sm: 'text-xs px-3 py-1.5',
  md: 'text-sm px-4 py-2.5',
  lg: 'text-base px-6 py-3',
};

const variants: Record<Variant, string> = {
  primary:
    'bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-glow hover:shadow-glow-lg',
  secondary:
    'bg-accent-400 text-white shadow-glow-accent hover:bg-accent-500',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger:
    'bg-gradient-to-br from-rose-500 to-red-700 text-white shadow-[0_8px_30px_-8px_rgba(244,63,94,0.6)] hover:shadow-[0_12px_40px_-8px_rgba(244,63,94,0.75)]',
};

export function GlowButton({
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  children,
  className,
  disabled,
  ...rest
}: Props) {
  return (
    <motion.button
      whileHover={{ scale: disabled || loading ? 1 : 1.03 }}
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
      className={cn(base, sizes[size], variants[variant], className)}
      disabled={disabled || loading}
      {...rest}
    >
      {(variant === 'primary' || variant === 'danger' || variant === 'secondary') && (
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer" />
      )}
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        icon
      )}
      {children}
    </motion.button>
  );
}
