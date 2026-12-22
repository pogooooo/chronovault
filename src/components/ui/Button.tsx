'use client';
import { ButtonHTMLAttributes, ReactNode } from 'react';
import { clsx } from 'clsx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  const base = [
    'relative inline-flex items-center justify-center gap-2',
    'font-sans font-semibold tracking-wide transition-all duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#091413]',
    'disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none',
    'select-none',
  ].join(' ');

  const variants = {
    primary: [
      'bg-[rgba(64,138,113,0.15)] border border-[rgba(64,138,113,0.45)]',
      'text-[#B0E4CC]',
      'hover:bg-[rgba(64,138,113,0.28)] hover:border-[#408A71] hover:text-[#B0E4CC]',
      'active:scale-[0.98]',
      'focus-visible:ring-[#408A71]',
    ].join(' '),
    secondary: [
      'bg-[rgba(176,228,204,0.06)] border border-[rgba(176,228,204,0.2)]',
      'text-[#B0E4CC]',
      'hover:bg-[rgba(176,228,204,0.12)] hover:border-[rgba(176,228,204,0.4)]',
      'active:scale-[0.98]',
      'focus-visible:ring-[#B0E4CC]',
    ].join(' '),
    danger: [
      'bg-[rgba(255,77,109,0.1)] border border-[rgba(255,77,109,0.35)]',
      'text-[#ff4d6d]',
      'hover:bg-[rgba(255,77,109,0.18)] hover:border-[#ff4d6d]',
      'active:scale-[0.98]',
      'focus-visible:ring-[#ff4d6d]',
    ].join(' '),
    ghost: [
      'bg-transparent border border-[rgba(64,138,113,0.2)]',
      'text-[rgba(176,228,204,0.5)]',
      'hover:bg-[rgba(64,138,113,0.1)] hover:border-[rgba(64,138,113,0.4)] hover:text-[#B0E4CC]',
      'active:scale-[0.98]',
      'focus-visible:ring-[#408A71]',
    ].join(' '),
  };

  const sizes = {
    sm: 'text-xs px-3.5 py-2 rounded-lg',
    md: 'text-sm px-5 py-2.5 rounded-xl',
    lg: 'text-base px-7 py-3.5 rounded-xl',
  };

  return (
    <button
      className={clsx(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      )}
      {children}
    </button>
  );
}
