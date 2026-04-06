'use client';

import { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'accent' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}

export default function Button({
  variant = 'default',
  size = 'md',
  active,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'uppercase tracking-y2k font-[family-name:var(--font-mono)] border transition-all duration-150 glitch-hover';

  const variants = {
    default: `border-accent/40 bg-surface text-primary hover:border-glow hover:bg-surface-light hover:shadow-[0_0_12px_var(--glow)]`,
    accent: `border-glow bg-accent/20 text-primary hover:bg-accent/30 hover:shadow-[0_0_16px_var(--glow)]`,
    ghost: `border-transparent bg-transparent text-muted hover:text-primary hover:border-accent/30`,
  };

  const sizes = {
    sm: 'px-2 py-1 text-[10px]',
    md: 'px-4 py-2 text-xs',
    lg: 'px-6 py-3 text-sm',
  };

  const activeClass = active
    ? 'border-glow bg-accent/20 shadow-[0_0_12px_var(--glow)]'
    : '';

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${activeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
