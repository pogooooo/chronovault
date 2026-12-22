'use client';
import { motion } from 'framer-motion';
import { useCountdown } from '@/hooks/useCountdown';
import { CapsuleData } from '@/lib/contract';
import { format } from 'date-fns';

interface CapsuleCardProps { capsule: CapsuleData; myAddress: string; onClick: () => void; }
type Status = 'sealed' | 'unlockable' | 'revealed';

function getStatus(c: CapsuleData): Status {
  if (c.isRevealed) return 'revealed';
  if (Date.now() / 1000 >= c.unlockTime) return 'unlockable';
  return 'sealed';
}

function CountdownBadge({ unlockTime }: { unlockTime: number }) {
  const { formatted, isExpired } = useCountdown(unlockTime);
  if (isExpired) return (
    <span className="px-2 py-0.5 rounded-full bg-[rgba(176,228,204,0.08)] border border-[rgba(176,228,204,0.25)] text-[#B0E4CC] text-[10px] font-sans font-semibold">
      개봉 가능
    </span>
  );
  return <span className="text-[rgba(176,228,204,0.35)] text-[11px] font-mono tabular-nums">{formatted}</span>;
}

export function CapsuleCard({ capsule, myAddress, onClick }: CapsuleCardProps) {
  const status = getStatus(capsule);
  const isCreator = capsule.creator.toLowerCase() === myAddress.toLowerCase();

  const borderColor = {
    sealed:    'border-[rgba(64,138,113,0.18)] hover:border-[rgba(64,138,113,0.4)]',
    unlockable:'border-[rgba(176,228,204,0.3)] shadow-[0_0_20px_rgba(176,228,204,0.04)]',
    revealed:  'border-[rgba(64,138,113,0.25)] hover:border-[rgba(64,138,113,0.45)]',
  }[status];

  const statusDot = {
    sealed:    'bg-[rgba(64,138,113,0.6)]',
    unlockable:'bg-[#B0E4CC] animate-pulse',
    revealed:  'bg-[rgba(64,138,113,0.8)]',
  }[status];

  const statusLabel = { sealed: '봉인 중', unlockable: '개봉 가능', revealed: '개봉 완료' }[status];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.025, y: -2 }} onClick={onClick}
      className={`rounded-2xl border bg-[rgba(40,90,72,0.18)] backdrop-blur-xl cursor-pointer overflow-hidden transition-all duration-250 ${borderColor}`}
    >
      {/* Thumbnail */}
      <div className="h-28 relative bg-[#091413] overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-t from-[rgba(9,20,19,0.9)] via-transparent to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-3xl opacity-50">
            {status === 'sealed' ? '🔒' : status === 'unlockable' ? '✨' : '📖'}
          </span>
        </div>
        <div className="absolute top-2.5 left-2.5 right-2.5 flex justify-between items-center">
          {isCreator ? (
            <span className="px-2 py-0.5 rounded-full bg-[rgba(9,20,19,0.7)] border border-[rgba(64,138,113,0.2)] text-[rgba(176,228,204,0.4)] text-[10px] font-sans">내 캡슐</span>
          ) : <span />}
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[rgba(9,20,19,0.7)] border border-[rgba(64,138,113,0.2)] text-[10px] font-sans text-[rgba(176,228,204,0.45)]">
            <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[rgba(176,228,204,0.8)] font-sans font-semibold text-sm truncate">캡슐 #{capsule.id}</p>
          {capsule.sharedWith.length > 0 && (
            <span className="text-[rgba(176,228,204,0.25)] font-sans text-[10px] shrink-0">공유 {capsule.sharedWith.length}명</span>
          )}
        </div>
        <div className="space-y-1">
          <p className="text-[rgba(176,228,204,0.25)] font-sans text-[10px] uppercase tracking-widest">개봉 시각</p>
          <p className="text-[rgba(176,228,204,0.45)] font-mono text-xs">{format(new Date(capsule.unlockTime * 1000), 'yy.MM.dd HH:mm')}</p>
        </div>
        {status === 'sealed' && (
          <div className="pt-0.5">
            <CountdownBadge unlockTime={capsule.unlockTime} />
          </div>
        )}
      </div>
    </motion.div>
  );
}
