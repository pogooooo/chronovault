'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useWallet } from '@/hooks/useWallet';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { GlowCard } from '@/components/ui/GlowCard';
import { CapsuleCard } from '@/components/dashboard/CapsuleCard';
import { CapsuleViewer } from '@/components/viewer/CapsuleViewer';
import { Step1Content } from '@/components/wizard/Step1Content';
import { Step2Time } from '@/components/wizard/Step2Time';
import { Step3Share } from '@/components/wizard/Step3Share';
import { Step4Seal } from '@/components/wizard/Step4Seal';
import { fetchMyCapsules, CapsuleData } from '@/lib/contract';
import toast from 'react-hot-toast';

type Screen = 'landing' | 'dashboard' | 'viewer' | 'create';

interface WizardData {
  title: string; text: string; files: File[]; thumbnails: string[];
  unlockTime: Date | null; sharedWith: string[]; email: string;
}
const initWizard: WizardData = {
  title: '', text: '', files: [], thumbnails: [],
  unlockTime: null, sharedWith: [], email: '',
};
const FAUCET_URL = 'https://sepoliafaucet.com';

export default function HomePage() {
  const wallet = useWallet();
  const [screen, setScreen]             = useState<Screen>('landing');
  const [wizardStep, setWizardStep]     = useState(0);
  const [wizardData, setWizardData]     = useState<WizardData>(initWizard);
  const [capsules, setCapsules]         = useState<CapsuleData[]>([]);
  const [selected, setSelected]         = useState<CapsuleData | null>(null);
  const [loading, setLoading]           = useState(false);
  const [isSealing, setIsSealing]       = useState(false);
  const [lowBalModal, setLowBalModal]   = useState(false);
  const [successModal, setSuccessModal] = useState(false);
  const [successResult, setSuccessResult] = useState<{ capsuleId: number; txHash: string } | null>(null);

  useEffect(() => {
    if (screen === 'dashboard' && wallet.address) loadCapsules();
  }, [screen, wallet.address]);

  const loadCapsules = async () => {
    if (!wallet.address) return;
    setLoading(true);
    try { setCapsules((await fetchMyCapsules(wallet.address)).sort((a, b) => b.id - a.id)); }
    catch { toast.error('캡슐 목록을 불러오지 못했습니다.'); }
    finally { setLoading(false); }
  };

  const handleEnterDashboard = async () => {
    if (!wallet.isConnected) { await wallet.connect(); return; }
    if (wallet.balance !== null && parseFloat(wallet.balance) < 0.001) { setLowBalModal(true); return; }
    setScreen('dashboard');
  };

  const handleCreateNew = () => { setWizardData(initWizard); setWizardStep(0); setScreen('create'); };

  const handleWizardNext = () => {
    if (wizardStep === 0 && !wizardData.title.trim()) { toast.error('제목을 입력하세요.'); return; }
    if (wizardStep === 1 && !wizardData.unlockTime)    { toast.error('개봉 시간을 설정하세요.'); return; }
    if (wizardData.unlockTime && wizardData.unlockTime <= new Date()) { toast.error('개봉 시간은 현재 시각 이후여야 합니다.'); return; }
    setWizardStep(s => s + 1);
  };

  const handleSealSuccess = (r: { capsuleId: number; txHash: string }) => { setSuccessResult(r); setSuccessModal(true); };
  const handleSuccessClose = () => { setSuccessModal(false); setScreen('dashboard'); setWizardData(initWizard); setWizardStep(0); };

  const wizardSteps = ['내용', '시간', '공유', '봉인'];

  /* ── VIEWER ────────────────────────────────────────────── */
  if (screen === 'viewer' && selected) {
    return <CapsuleViewer capsule={selected} myAddress={wallet.address || ''} onBack={() => setScreen('dashboard')} />;
  }

  /* ── CREATE WIZARD ─────────────────────────────────────── */
  if (screen === 'create') {
    return (
      <div className="min-h-screen bg-app">
        <div className="min-h-screen flex flex-col max-w-2xl mx-auto">
          {/* Header */}
          <header className="flex items-center justify-between px-6 py-4 border-b border-[rgba(64,138,113,0.15)]">
            <button onClick={() => setScreen('dashboard')}
              className="text-[rgba(176,228,204,0.35)] hover:text-[#B0E4CC] font-sans text-sm transition-colors">
              ← 취소
            </button>
            <span className="font-display text-xs text-[rgba(176,228,204,0.35)] tracking-[0.2em] uppercase">새 타임캡슐</span>
            <div className="w-12" />
          </header>

          {/* Steps */}
          <div className="flex items-center px-6 py-5">
            {wizardSteps.map((label, i) => (
              <div key={i} className="flex items-center flex-1 last:flex-none">
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-sans font-semibold transition-all ${
                    i < wizardStep  ? 'bg-[rgba(64,138,113,0.2)] border border-[rgba(64,138,113,0.5)] text-[#408A71]' :
                    i === wizardStep ? 'bg-[rgba(176,228,204,0.08)] border border-[rgba(176,228,204,0.5)] text-[#B0E4CC]' :
                                       'bg-[rgba(64,138,113,0.05)] border border-[rgba(64,138,113,0.15)] text-[rgba(176,228,204,0.2)]'
                  }`}>
                    {i < wizardStep ? '✓' : i + 1}
                  </div>
                  <span className={`text-xs font-sans hidden sm:block ${
                    i === wizardStep ? 'text-[#B0E4CC]' : i < wizardStep ? 'text-[rgba(176,228,204,0.35)]' : 'text-[rgba(176,228,204,0.15)]'
                  }`}>{label}</span>
                </div>
                {i < wizardSteps.length - 1 && (
                  <div className={`flex-1 h-px mx-3 ${i < wizardStep ? 'bg-[rgba(64,138,113,0.4)]' : 'bg-[rgba(64,138,113,0.1)]'}`} />
                )}
              </div>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-6 pb-6">
            <AnimatePresence mode="wait">
              <motion.div key={wizardStep}
                initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }}>
                {wizardStep === 0 && <Step1Content data={wizardData} onChange={d => setWizardData(p => ({ ...p, ...d }))} />}
                {wizardStep === 1 && <Step2Time unlockTime={wizardData.unlockTime} onChange={d => setWizardData(p => ({ ...p, unlockTime: d }))} />}
                {wizardStep === 2 && <Step3Share sharedWith={wizardData.sharedWith} onChange={a => setWizardData(p => ({ ...p, sharedWith: a }))} />}
                {wizardStep === 3 && wallet.address && (
                  <Step4Seal data={wizardData as any} address={wallet.address} onSuccess={handleSealSuccess} onSealingChange={setIsSealing} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Nav */}
          {wizardStep < 3 && (
            <div className="px-6 py-4 border-t border-[rgba(64,138,113,0.15)] flex gap-3">
              {wizardStep > 0 && <Button variant="ghost" onClick={() => setWizardStep(s => s - 1)} className="flex-1">← 이전</Button>}
              <Button variant="primary" onClick={handleWizardNext} className="flex-1">
                {wizardStep === 2 ? '검토 및 봉인 →' : '다음 →'}
              </Button>
            </div>
          )}
        </div>

        {/* Success modal */}
        <Modal isOpen={successModal} size="md">
          <div className="text-center space-y-5">
            <motion.div className="text-4xl" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 0.6 }}>🔒</motion.div>
            <div>
              <h3 className="font-display text-base text-[#B0E4CC] mb-1 tracking-wide">봉인 완료</h3>
              <p className="text-[rgba(176,228,204,0.45)] font-sans text-sm">타임캡슐이 블록체인에 영구 기록되었습니다.</p>
            </div>
            {successResult && (
              <div className="glass rounded-xl p-4 text-left space-y-2.5">
                <Row label="캡슐 ID" value={`#${successResult.capsuleId}`} accent />
                <Row label="Tx Hash" value={
                  <a href={`https://sepolia.etherscan.io/tx/${successResult.txHash}`} target="_blank" rel="noopener noreferrer"
                    className="text-[#408A71] hover:underline font-mono text-xs">
                    {successResult.txHash.slice(0, 12)}…{successResult.txHash.slice(-6)}
                  </a>
                } />
              </div>
            )}
            <Button variant="primary" onClick={handleSuccessClose} className="w-full">보관소에서 확인 →</Button>
          </div>
        </Modal>
      </div>
    );
  }

  /* ── DASHBOARD ─────────────────────────────────────────── */
  if (screen === 'dashboard') {
    return (
      <div className="min-h-screen bg-app">
        <header className="sticky top-0 z-20 border-b border-[rgba(64,138,113,0.15)]"
          style={{ background: 'rgba(9,20,19,0.92)', backdropFilter: 'blur(20px)' }}>
          <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
            <span className="font-display text-[#B0E4CC] text-sm tracking-[0.2em]">CHRONOVAULT</span>
            <div className="flex items-center gap-4">
              {wallet.address && (
                <div className="hidden sm:flex items-center gap-3 text-xs font-mono">
                  <span className="text-[rgba(176,228,204,0.3)]">{wallet.address.slice(0,6)}…{wallet.address.slice(-4)}</span>
                  <span className={`px-2 py-0.5 rounded-full border text-xs ${
                    parseFloat(wallet.balance||'0') < 0.001
                      ? 'border-[#ff4d6d]/40 text-[#ff4d6d] bg-[#ff4d6d]/5'
                      : 'border-[rgba(64,138,113,0.3)] text-[rgba(176,228,204,0.5)] bg-[rgba(64,138,113,0.08)]'
                  }`}>
                    {wallet.balance} ETH
                  </span>
                </div>
              )}
              <Button variant="primary" size="sm" onClick={handleCreateNew}>+ 새 캡슐</Button>
            </div>
          </div>
        </header>

        {wallet.isWrongNetwork && (
          <div className="bg-[#ff4d6d]/8 border-b border-[#ff4d6d]/20 text-[#ff4d6d] text-xs font-sans text-center py-2.5 px-4">
            ⚠ Sepolia 테스트넷으로 전환해 주세요
          </div>
        )}
        {wallet.balance !== null && parseFloat(wallet.balance) < 0.001 && (
          <div className="bg-[rgba(176,228,204,0.04)] border-b border-[rgba(176,228,204,0.1)] text-[rgba(176,228,204,0.6)] text-xs font-sans text-center py-2.5 px-4">
            가스비가 부족합니다.&nbsp;
            <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="underline font-semibold">Faucet →</a>
          </div>
        )}

        <main className="max-w-6xl mx-auto px-5 py-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-sans text-[rgba(176,228,204,0.7)] font-semibold text-sm">
              보관소 <span className="text-[rgba(176,228,204,0.25)] font-normal ml-1">({capsules.length})</span>
            </h2>
            <button onClick={loadCapsules} className="text-[rgba(176,228,204,0.3)] hover:text-[rgba(176,228,204,0.7)] font-sans text-xs transition-colors">
              새로고침 ↺
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-52 rounded-2xl shimmer" />)}
            </div>
          ) : capsules.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28 gap-5">
              <div className="w-14 h-14 rounded-2xl glass flex items-center justify-center text-2xl">🔒</div>
              <p className="text-[rgba(176,228,204,0.35)] font-sans text-sm">아직 타임캡슐이 없습니다</p>
              <Button variant="primary" onClick={handleCreateNew}>첫 번째 캡슐 만들기</Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {capsules.map(c => (
                <CapsuleCard key={c.id} capsule={c} myAddress={wallet.address!} onClick={() => { setSelected(c); setScreen('viewer'); }} />
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  /* ── LANDING ───────────────────────────────────────────── */
  return (
    <div className="min-h-screen bg-app bg-app-glow relative overflow-hidden">
      <header className="relative z-10 flex items-center justify-center px-6 sm:px-10 py-5">
        <div className="font-display text-[#B0E4CC] text-sm tracking-[0.2em]">CHRONOVAULT</div>
        {wallet.isConnected && (
          <button onClick={() => setScreen('dashboard')}
            className="absolute right-6 sm:right-10 text-[rgba(176,228,204,0.3)] hover:text-[rgba(176,228,204,0.7)] font-sans text-sm transition-colors">
            보관소 →
          </button>
        )}
      </header>

      {/* Hero */}
      <section className="relative z-10 flex flex-col items-center justify-center min-h-[82vh] text-center px-5">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="space-y-7">

          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="font-display font-black text-[#B0E4CC] tracking-[0.12em] mx-auto"
            style={{ fontSize: 'clamp(2.4rem, 7vw, 5rem)' }}>
            CHRONOVAULT
          </motion.h1>

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="space-y-2">
            <p className="font-sans font-semibold text-[rgba(176,228,204,0.85)] text-xl leading-snug">
              기억을 블록체인에 봉인하세요
            </p>
            <p className="font-sans text-[rgba(176,228,204,0.35)] text-base leading-relaxed">
              개봉 날짜가 되기 전까지 그 누구도 내용을 열 수 없습니다
            </p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
            className="flex flex-col items-center gap-3 pt-2">
            {!wallet.isConnected ? (
              <Button variant="primary" size="lg" onClick={wallet.connect} loading={wallet.isConnecting} className="min-w-52">
                MetaMask로 시작하기
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={handleEnterDashboard} className="min-w-52">
                보관소 입장하기 →
              </Button>
            )}
            {wallet.isConnected && (
              <p className="text-[rgba(176,228,204,0.2)] font-mono text-xs">
                {wallet.address?.slice(0,6)}…{wallet.address?.slice(-4)}
                <span className="mx-2 text-[rgba(176,228,204,0.1)]">·</span>
                <span className={parseFloat(wallet.balance||'0') < 0.001 ? 'text-[#ff4d6d]/60' : 'text-[rgba(176,228,204,0.25)]'}>
                  {wallet.balance} ETH
                </span>
              </p>
            )}
          </motion.div>
        </motion.div>
      </section>

      {/* How it works */}
      <section className="relative z-10 max-w-3xl mx-auto px-5 pb-24">
        <div className="w-full h-px bg-gradient-to-r from-transparent via-[rgba(64,138,113,0.3)] to-transparent mb-12" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { num: '01', title: '봉인',  desc: '암호화된 내용을 IPFS에 저장하고, 잠금 시간을 스마트 컨트랙트에 기록합니다.' },
            { num: '02', title: '잠금',  desc: '설정한 날짜 이전에는 어떤 방법으로도 내용을 볼 수 없습니다.' },
            { num: '03', title: '개봉',  desc: '시간이 되면 온체인 트랜잭션으로 개봉하고, 내용이 영원히 블록체인에 기록됩니다.' },
          ].map((item, i) => (
            <motion.div key={item.num} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
              <GlowCard className="p-5 space-y-3 h-full">
                <div className="flex items-center justify-between">
                  <span className="font-sans font-bold text-[rgba(176,228,204,0.7)] text-sm">{item.title}</span>
                  <span className="font-mono text-[rgba(176,228,204,0.1)] text-xs">{item.num}</span>
                </div>
                <p className="text-[rgba(176,228,204,0.35)] font-sans text-xs leading-relaxed">{item.desc}</p>
              </GlowCard>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Low balance modal */}
      <Modal isOpen={lowBalModal} onClose={() => setLowBalModal(false)} title="Sepolia ETH 부족" size="sm">
        <div className="space-y-4">
          <p className="text-[rgba(176,228,204,0.5)] font-sans text-sm leading-relaxed">
            가스비로 지불할 Sepolia ETH가 부족합니다. Faucet에서 무료로 충전할 수 있습니다.
          </p>
          <div className="flex gap-3">
            <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer"
              className="flex-1 text-center py-2.5 rounded-xl border border-[rgba(64,138,113,0.4)] text-[#408A71] hover:bg-[rgba(64,138,113,0.1)] font-sans text-sm transition-colors">
              Faucet 열기 →
            </a>
            <button onClick={() => { setLowBalModal(false); setScreen('dashboard'); }}
              className="flex-1 py-2.5 rounded-xl border border-[rgba(64,138,113,0.15)] text-[rgba(176,228,204,0.4)] hover:text-[#B0E4CC] hover:bg-[rgba(64,138,113,0.08)] font-sans text-sm transition-colors">
              그냥 입장
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[rgba(176,228,204,0.35)] font-sans text-xs shrink-0">{label}</span>
      <span className={`font-mono text-xs truncate ${accent ? 'text-[#408A71]' : 'text-[rgba(176,228,204,0.7)]'}`}>{value}</span>
    </div>
  );
}
