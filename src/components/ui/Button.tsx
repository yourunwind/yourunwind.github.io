import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ink' | 'soft';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  block?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  primary:
    'text-accent-ink bg-[linear-gradient(135deg,var(--accent),var(--accent-2))] shadow-[0_6px_20px_-8px_color-mix(in_srgb,var(--accent)_70%,transparent)] hover:brightness-[1.04] hover:shadow-[0_10px_28px_-10px_color-mix(in_srgb,var(--accent)_80%,transparent)]',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2',
  danger: 'bg-danger text-white hover:brightness-110 shadow-[0_6px_18px_-8px_color-mix(in_srgb,var(--danger)_70%,transparent)]',
  ink: 'bg-ink text-surface hover:opacity-90',
  soft: 'bg-accent-soft text-accent-text hover:brightness-[0.98]',
};

const SIZES: Record<Size, string> = {
  sm: 'h-11 sm:h-9 px-3.5 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2 rounded-2xl',
  icon: 'h-11 w-11 rounded-xl',
  'icon-sm': 'h-11 w-11 sm:h-9 sm:w-9 rounded-xl',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, iconRight, block, className = '', children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-all duration-200 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 ${VARIANTS[variant]} ${SIZES[size]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  );
});
