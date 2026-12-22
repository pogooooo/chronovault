'use client';
import { useState } from 'react';
import { ethers } from 'ethers';

interface Step3Props { sharedWith: string[]; onChange: (a: string[]) => void; }

export function Step3Share({ sharedWith, onChange }: Step3Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const add = () => {
    setError('');
    const addr = input.trim();
    if (!addr) return;
    if (!ethers.isAddress(addr)) { setError('유효하지 않은 이더리움 주소입니다.'); return; }
    if (sharedWith.includes(addr.toLowerCase())) { setError('이미 추가된 주소입니다.'); return; }
    onChange([...sharedWith, addr.toLowerCase()]);
    setInput('');
  };

  return (
    <div className="space-y-5">
      {/* Notice */}
      <div className="flex gap-2.5 p-3.5 rounded-xl border border-white/8 bg-white/[0.02]">
        <span className="text-white/30 text-sm shrink-0">⚠</span>
        <p className="text-white/40 font-sans text-xs leading-relaxed">
          공유 대상자는 지금만 지정 가능하며, 이후 추가하거나 삭제할 수 없습니다.
        </p>
      </div>

      {/* Input */}
      <div className="space-y-1.5">
        <label className="block text-xs text-white/30 font-sans uppercase tracking-wider">지갑 주소 추가</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => { setInput(e.target.value); setError(''); }}
            onKeyDown={e => e.key === 'Enter' && add()}
            placeholder="0x…"
            className="cv-input flex-1"
          />
          <button
            onClick={add}
            className="px-4 rounded-xl border border-white/15 text-white/60 hover:bg-white/5 hover:text-white/90 font-sans text-sm font-medium transition-all whitespace-nowrap"
          >
            추가
          </button>
        </div>
        {error && <p className="text-neon-red/80 font-sans text-xs">{error}</p>}
      </div>

      {sharedWith.length === 0 ? (
        <div className="text-center py-10 rounded-xl border border-white/5 bg-white/[0.015]">
          <p className="text-white/30 font-sans text-sm">공유 없음 — 나만 열람 가능</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-white/25 font-sans uppercase tracking-wider">공유 대상 ({sharedWith.length}명)</p>
          {sharedWith.map((addr, i) => (
            <div key={i} className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-white/8 bg-white/[0.02]">
              <span className="text-neon-cyan/70 font-mono text-xs">{addr.slice(0,8)}…{addr.slice(-6)}</span>
              <button
                onClick={() => onChange(sharedWith.filter((_, j) => j !== i))}
                className="text-white/20 hover:text-neon-red/70 font-sans text-xs transition-colors ml-3"
              >
                제거
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="p-3.5 rounded-xl border border-white/5 bg-white/[0.015]">
        <p className="text-white/25 font-sans text-xs leading-relaxed">
          공유된 주소의 소유자는 잠금 해제 시간 이후 캡슐을 열람할 수 있습니다.
        </p>
      </div>
    </div>
  );
}
