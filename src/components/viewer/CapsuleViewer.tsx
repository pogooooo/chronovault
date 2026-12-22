'use client';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useCountdown } from '@/hooks/useCountdown';
import { Button } from '@/components/ui/Button';
import { CapsuleData, revealCapsule, fetchCapsule } from '@/lib/contract';
import { fetchFromIPFS } from '@/lib/ipfs';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const SpaceScene = dynamic(
  () => import('@/components/3d/SpaceScene').then(m => ({ default: m.SpaceScene })),
  { ssr: false }
);

interface CapsuleViewerProps { capsule: CapsuleData; myAddress: string; onBack: () => void; }
interface DecryptedContent { title: string; text: string; files: Array<{ name: string; type: string; data: string }>; email?: string; }

async function sendNotification(
  email: string, capsuleId: number, capsuleTitle: string, unlockDate: string
): Promise<'sent' | 'skipped' | 'error'> {
  try {
    const res  = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, capsuleId, capsuleTitle, unlockDate }),
    });
    const body = await res.json().catch(() => ({})) as { ok?: boolean; skipped?: boolean; error?: unknown };
    console.log('[notify] response:', res.status, body);
    if (!res.ok)       return 'error';
    if (body.skipped)  return 'skipped';   // RESEND_API_KEY 미설정
    if (!body.ok)      return 'error';
    return 'sent';
  } catch (err) {
    console.error('[notify] fetch 오류:', err);
    return 'error';
  }
}

export function CapsuleViewer({ capsule, myAddress, onBack }: CapsuleViewerProps) {
  const countdown = useCountdown(capsule.unlockTime);
  const [revealed,    setRevealed]    = useState(capsule.isRevealed);
  const [shaking,     setShaking]     = useState(false);
  const [opening,     setOpening]     = useState(false);
  const [revealing,   setRevealing]   = useState(false);
  const [content,     setContent]     = useState<DecryptedContent | null>(null);
  const [showContent, setShowContent] = useState(false);
  const shakeTimer      = useRef<ReturnType<typeof setTimeout>>();
  const notificationSent = useRef(false);             // 이메일 중복 발송 방지
  const wasExpiredOnMount = useRef(countdown.isExpired); // 마운트 시 이미 만료된 경우 제외

  const unlockDate = format(new Date(capsule.unlockTime * 1000), 'yyyy년 MM월 dd일 HH:mm');

  // 카운트다운이 0이 되는 순간 이메일 발송 (페이지를 열고 있을 때만)
  useEffect(() => {
    if (!countdown.isExpired) return;               // 아직 잠김
    if (wasExpiredOnMount.current) return;          // 이미 만료된 채로 마운트됨 → 스킵
    if (notificationSent.current) return;           // 이미 발송

    notificationSent.current = true;

    // IPFS에서 이메일 주소 읽어서 발송 (reveal TX 없이)
    fetchFromIPFS(capsule.ipfsCID).then(ipfsData => {
      try {
        const parsed = JSON.parse(
          decodeURIComponent(escape(atob(ipfsData.encryptedSymmetricKey)))
        ) as DecryptedContent;
        if (parsed.email) {
          console.log('[notify] 개봉 시각 도달 → 이메일 발송:', parsed.email);
          sendNotification(parsed.email, capsule.id, parsed.title, unlockDate);
        }
      } catch {}
    }).catch(() => {});
  }, [countdown.isExpired]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLockedClick = () => {
    if (countdown.isExpired || showContent) return;
    setShaking(true);
    clearTimeout(shakeTimer.current);
    shakeTimer.current = setTimeout(() => setShaking(false), 550);
  };

  const doDecrypt = async () => {
    try {
      toast.loading('복호화 중…', { id: 'dec' });
      const ipfsData = await fetchFromIPFS(capsule.ipfsCID);
      const parsed = JSON.parse(
        decodeURIComponent(escape(atob(ipfsData.encryptedSymmetricKey)))
      ) as DecryptedContent;
      setContent(parsed);
      setShowContent(true);
      setOpening(true);
      setRevealed(true);
      toast.success('개봉 완료!', { id: 'dec' });
    } catch {
      toast.error('복호화 실패. 권한을 확인하세요.', { id: 'dec' });
      setRevealing(false);
      setOpening(false);
    }
  };

  const handleReveal = async () => {
    if (!countdown.isExpired) return;
    if (revealed) { await doDecrypt(); return; }
    setRevealing(true);
    try {
      const latest = await fetchCapsule(capsule.id);
      if (latest.isRevealed) { setRevealed(true); await doDecrypt(); return; }
      toast.loading('MetaMask에서 트랜잭션을 승인해 주세요…', { id: 'rtx' });
      await revealCapsule(capsule.id);
      toast.success('온체인 개봉 기록 완료!', { id: 'rtx' });
      await doDecrypt();
    } catch (err: any) {
      toast.error(err.message || '트랜잭션 실패', { id: 'rtx' });
      setRevealing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#091413] flex flex-col">
      {/* Back */}
      <div className="absolute top-4 left-4 z-20">
        <button onClick={onBack}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[rgba(64,138,113,0.2)] bg-[rgba(9,20,19,0.8)] text-[rgba(176,228,204,0.35)] hover:text-[#B0E4CC] font-sans text-xs transition-all">
          ← 보관소
        </button>
      </div>

      {/* 3D Box */}
      <div className="relative flex-1 cursor-pointer" style={{ minHeight: '70vh' }} onClick={handleLockedClick}>
        <div className={`absolute inset-0 ${shaking ? 'animate-shake' : ''}`}>
          <SpaceScene isOpening={opening} isShaking={shaking} boxScale={1.3} />
        </div>

        {/* Countdown */}
        {!countdown.isExpired && !showContent && (
          <div className="absolute inset-0 flex flex-col items-end justify-end pb-20 pr-8 pointer-events-none">
            <div className="text-right space-y-1.5">
              <p className="text-[rgba(176,228,204,0.25)] font-sans text-xs uppercase tracking-widest">개봉까지</p>
              <div className="font-display tabular-nums text-[#B0E4CC] animate-countdown-tick"
                style={{ fontSize: 'clamp(1.8rem, 6vw, 3.5rem)' }}>
                {countdown.formatted}
              </div>
              <p className="text-[rgba(176,228,204,0.15)] font-mono text-xs">{unlockDate}</p>
            </div>
          </div>
        )}

        {/* Opening flash */}
        {opening && (
          <motion.div className="absolute inset-0 pointer-events-none"
            initial={{ opacity: 0 }} animate={{ opacity: [0, 0.25, 0] }} transition={{ duration: 1.6 }}
            style={{ background: 'radial-gradient(circle at center, rgba(176,228,204,0.12), transparent 65%)' }}
          />
        )}
      </div>

      {/* Bottom bar */}
      <div className="border-t border-[rgba(64,138,113,0.15)]"
        style={{ background: 'rgba(9,20,19,0.96)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-lg mx-auto px-5 py-4 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-[rgba(176,228,204,0.2)]">
            <span>#{capsule.id}</span>
            <span>{capsule.creator.slice(0,6)}…{capsule.creator.slice(-4)}</span>
            <span>{capsule.sharedWith.length > 0 ? `공유 ${capsule.sharedWith.length}명` : '비공개'}</span>
          </div>
          {countdown.isExpired && !showContent ? (
            <Button variant="primary" size="lg" onClick={handleReveal} loading={revealing} className="w-full">
              {revealed ? '내용 보기' : '개봉하기'}
            </Button>
          ) : !countdown.isExpired ? (
            <p className="text-center text-[rgba(176,228,204,0.2)] font-sans text-xs py-1">잠금 해제 전까지 내용을 볼 수 없습니다</p>
          ) : null}
        </div>
      </div>

      {/* Content modal */}
      <AnimatePresence>
        {showContent && content && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(9,20,19,0.97)', backdropFilter: 'blur(24px)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl"
              style={{ background: '#0d2019', border: '1px solid rgba(64,138,113,0.3)', boxShadow: '0 24px 80px rgba(0,0,0,0.8)' }}
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', damping: 18, stiffness: 280 }}>
              <div className="h-px bg-gradient-to-r from-transparent via-[rgba(64,138,113,0.5)] to-transparent" />
              <div className="p-8 space-y-6">
                <div className="text-center space-y-2">
                  <h2 className="font-display text-lg text-[#B0E4CC] tracking-wide">{content.title}</h2>
                  <p className="text-[rgba(176,228,204,0.3)] font-sans text-xs">{unlockDate} · 개봉 완료</p>
                </div>
                {content.text && (
                  <motion.div className="rounded-xl border border-[rgba(64,138,113,0.2)] bg-[rgba(40,90,72,0.12)] p-5"
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                    <p className="text-[rgba(176,228,204,0.75)] font-sans text-sm leading-relaxed whitespace-pre-wrap">{content.text}</p>
                  </motion.div>
                )}
                {content.files?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[rgba(176,228,204,0.25)] font-sans text-xs uppercase tracking-wider">첨부 파일</p>
                    {content.files.map((file, i) => (
                      <motion.div key={i} className="rounded-xl border border-[rgba(64,138,113,0.2)] bg-[rgba(40,90,72,0.1)] p-3.5"
                        initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.08 }}>
                        {file.type?.startsWith('image/') ? (
                          <img src={file.data} alt={file.name} className="max-w-full rounded-lg" />
                        ) : (
                          <div className="flex items-center gap-3">
                            <span className="text-[rgba(176,228,204,0.4)] text-lg">
                              {file.type?.startsWith('video/') ? '▶' : file.type?.startsWith('audio/') ? '♪' : '↓'}
                            </span>
                            <a href={file.data} download={file.name} className="text-[#408A71] font-sans text-sm hover:underline">{file.name}</a>
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </div>
                )}
                <div className="flex gap-3 pt-1">
                  <button onClick={() => setShowContent(false)}
                    className="flex-1 py-2.5 rounded-xl border border-[rgba(64,138,113,0.2)] text-[rgba(176,228,204,0.35)] hover:text-[#B0E4CC] hover:bg-[rgba(64,138,113,0.08)] font-sans text-sm transition-all">
                    닫기
                  </button>
                  <button onClick={onBack}
                    className="flex-1 py-2.5 rounded-xl border border-[rgba(64,138,113,0.35)] text-[#408A71] hover:text-[#B0E4CC] hover:bg-[rgba(64,138,113,0.12)] font-sans text-sm font-medium transition-all">
                    보관소로 →
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
