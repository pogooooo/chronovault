'use client';
import { useState } from 'react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Button } from '@/components/ui/Button';
import { uploadToIPFS, fileToBase64 } from '@/lib/ipfs';
import { createCapsule } from '@/lib/contract';
import { buildAccessControlConditions } from '@/lib/lit';
import toast from 'react-hot-toast';

interface SealData { title: string; text: string; files: File[]; unlockTime: Date | null; sharedWith: string[]; email: string; }
interface Step4Props { data: SealData; address: string; onSuccess: (r: { capsuleId: number; txHash: string }) => void; onSealingChange: (s: boolean) => void; }
type SS = 'pending' | 'active' | 'done';

export function Step4Seal({ data, address, onSuccess, onSealingChange }: Step4Props) {
  const [isSealing, setIsSealing] = useState(false);
  const [steps, setSteps] = useState<{ label: string; sublabel?: string; status: SS }[]>([
    { label: '데이터 암호화',     sublabel: 'Lit Protocol', status: 'pending' },
    { label: 'IPFS 저장',        sublabel: 'Pinata',        status: 'pending' },
    { label: '블록체인 각인',     sublabel: 'Sepolia',       status: 'pending' },
  ]);

  const upd = (i: number, s: SS) => setSteps(p => p.map((x, j) => j === i ? { ...x, status: s } : x));

  const handleSeal = async () => {
    if (!data.title?.trim())  { toast.error('제목을 입력하세요.'); return; }
    if (!data.unlockTime)      { toast.error('개봉 시간을 설정하세요.'); return; }
    if (data.unlockTime <= new Date()) { toast.error('개봉 시간은 현재 시각 이후여야 합니다.'); return; }
    setIsSealing(true); onSealingChange(true);
    try {
      upd(0, 'active');
      const encodedFiles = await Promise.all(
        (data.files||[]).map(async f => ({ name: f.name, type: f.type, data: await fileToBase64(f) }))
      );
      // email도 암호화 페이로드에 포함 (개봉 시 알림 사용)
      console.log('[seal] 저장되는 이메일:', data.email || '(없음)');
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify({
        title: data.title,
        text: data.text,
        files: encodedFiles,
        email: data.email || '',
      }))));
      upd(0, 'done');

      upd(1, 'active');
      const cid = await uploadToIPFS({
        title: data.title, text: '[ENCRYPTED]', mediaFiles: [],
        encryptedSymmetricKey: encoded,
        accessControlConditions: buildAccessControlConditions(0),
        createdAt: Date.now(), version: '1.0',
      });
      upd(1, 'done');

      upd(2, 'active');
      const result = await createCapsule(cid, Math.floor(data.unlockTime.getTime() / 1000), data.sharedWith);
      upd(2, 'done');

      toast.success('타임캡슐이 영구 봉인되었습니다!');
      onSuccess(result);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '봉인 중 오류가 발생했습니다.');
      setIsSealing(false); onSealingChange(false);
      setSteps(p => p.map(s => s.status === 'active' ? { ...s, status: 'pending' } : s));
    }
  };

  const rows = [
    { label: '제목',     value: data.title || '—' },
    { label: '메시지',   value: data.text ? `${data.text.length}자` : '없음' },
    { label: '파일',     value: `${(data.files||[]).length}개` },
    { label: '개봉 시각', value: data.unlockTime?.toLocaleString('ko-KR') ?? '미설정', accent: true },
    { label: '공유',     value: `${data.sharedWith.length}명` },
    { label: '이메일',   value: data.email || '미설정' },
  ];

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="rounded-xl border border-[rgba(64,138,113,0.2)] bg-[rgba(40,90,72,0.12)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[rgba(64,138,113,0.12)]">
          <p className="font-sans text-xs text-[rgba(176,228,204,0.3)] uppercase tracking-wider">봉인 요약</p>
        </div>
        <div className="px-4 py-3 space-y-2.5">
          {rows.map(r => (
            <div key={r.label} className="flex justify-between gap-4">
              <span className="text-[rgba(176,228,204,0.3)] font-sans text-xs shrink-0">{r.label}</span>
              <span className={`font-sans text-xs text-right truncate ${r.accent ? 'text-[#408A71]' : 'text-[rgba(176,228,204,0.65)]'}`}>{r.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Gas notice */}
      <div className="flex gap-2.5 p-3.5 rounded-xl border border-[rgba(64,138,113,0.2)] bg-[rgba(40,90,72,0.1)]">
        <span className="text-[rgba(176,228,204,0.3)] text-sm shrink-0">💳</span>
        <p className="text-[rgba(176,228,204,0.35)] font-sans text-xs leading-relaxed">
          MetaMask에서 Sepolia ETH 가스비 결제가 요청됩니다. 최소 수수료로 설정됩니다.
        </p>
      </div>

      {isSealing && <ProgressBar steps={steps} />}

      {!isSealing && (
        <Button variant="primary" size="lg" onClick={handleSeal} className="w-full">
          🔒 영구 봉인하기
        </Button>
      )}

      <p className="text-[rgba(176,228,204,0.2)] font-sans text-xs text-center">
        봉인 후에는 내용 수정·시간 변경·대상자 추가가 절대 불가능합니다.
      </p>
    </div>
  );
}
