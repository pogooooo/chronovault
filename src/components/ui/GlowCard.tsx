'use client';
import { ReactNode } from 'react';
import { clsx } from 'clsx';

interface GlowCardProps {
  children: ReactNode;
  className?: string;
  color?: 'default' | 'accent' | 'light';
  onClick?: () => void;
  hoverable?: boolean;
}

export function GlowCard({ children, className, color = 'default', onClick, hoverable = false }: GlowCardProps) {
  const styles = {
    default: 'border-[rgba(64,138,113,0.18)] hover:border-[rgba(64,138,113,0.38)]',
    accent:  'border-[rgba(64,138,113,0.35)] hover:border-[rgba(64,138,113,0.6)]',
    light:   'border-[rgba(176,228,204,0.2)] hover:border-[rgba(176,228,204,0.4)]',
  };

  return (
    <div
      className={clsx(
        'relative rounded-2xl border transition-all duration-300',
        'bg-[rgba(40,90,72,0.22)] backdrop-blur-xl',
        styles[color],
        hoverable && 'cursor-pointer hover:-translate-y-0.5',
        className
      )}
      onClick={onClick}
    >
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[rgba(176,228,204,0.025)] to-transparent pointer-events-none" />
      <div className="relative">{children}</div>
    </div>
  );
}
