'use client';
import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { generateMosaicThumbnail } from '@/lib/ipfs';

interface Step1Data { title: string; text: string; files: File[]; thumbnails: string[]; email: string; }
interface Step1Props { data: Step1Data; onChange: (d: Step1Data) => void; }

const MAX = 10 * 1024 * 1024;

export function Step1Content({ data, onChange }: Step1Props) {
  const [err, setErr] = useState('');

  const onDrop = useCallback(async (accepted: File[]) => {
    setErr('');
    const big = accepted.filter(f => f.size > MAX);
    if (big.length) { setErr('각 파일은 10MB 이하여야 합니다.'); return; }
    const thumbs = await Promise.all(accepted.map(generateMosaicThumbnail));
    onChange({ ...data, files: [...data.files, ...accepted], thumbnails: [...data.thumbnails, ...thumbs] });
  }, [data, onChange]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'image/*': [], 'video/*': [], 'audio/*': [], 'application/pdf': [] }, maxSize: MAX,
  });

  const removeFile = (i: number) => onChange({
    ...data,
    files: data.files.filter((_, j) => j !== i),
    thumbnails: data.thumbnails.filter((_, j) => j !== i),
  });

  return (
    <div className="space-y-5">
      {/* Title */}
      <div className="space-y-1.5">
        <label className="block text-xs text-[rgba(176,228,204,0.4)] font-sans uppercase tracking-wider">캡슐 제목</label>
        <input type="text" value={data.title}
          onChange={e => onChange({ ...data, title: e.target.value })}
          placeholder="미래의 나에게…" maxLength={100}
          className="cv-input"
        />
        <p className="text-right text-[11px] text-[rgba(176,228,204,0.2)]">{data.title.length}/100</p>
      </div>

      {/* Message */}
      <div className="space-y-1.5">
        <label className="block text-xs text-[rgba(176,228,204,0.4)] font-sans uppercase tracking-wider">메시지</label>
        <textarea value={data.text}
          onChange={e => onChange({ ...data, text: e.target.value })}
          placeholder="봉인할 내용을 입력하세요. 이 메시지는 시간이 열리기 전까지 아무도 볼 수 없습니다…"
          rows={6} maxLength={5000}
          className="cv-input resize-none"
        />
        <p className="text-right text-[11px] text-[rgba(176,228,204,0.2)]">{data.text.length}/5000</p>
      </div>

      {/* Email notification */}
      <div className="space-y-1.5">
        <label className="block text-xs text-[rgba(176,228,204,0.4)] font-sans uppercase tracking-wider">
          개봉 알림 이메일 <span className="normal-case text-[rgba(176,228,204,0.25)] ml-1">(선택)</span>
        </label>
        <input type="email" value={data.email}
          onChange={e => onChange({ ...data, email: e.target.value })}
          placeholder="capsule@example.com"
          className="cv-input"
        />
        <p className="text-[11px] text-[rgba(176,228,204,0.2)] font-sans">
          입력 시 캡슐 개봉 시 이메일로 알림을 보냅니다
        </p>
      </div>

      {/* File drop */}
      <div className="space-y-1.5">
        <label className="block text-xs text-[rgba(176,228,204,0.4)] font-sans uppercase tracking-wider">파일 첨부 (선택 · 각 10MB 이하)</label>
        <div {...getRootProps()} className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          isDragActive
            ? 'border-[rgba(64,138,113,0.6)] bg-[rgba(64,138,113,0.06)]'
            : 'border-[rgba(64,138,113,0.2)] hover:border-[rgba(64,138,113,0.4)] hover:bg-[rgba(64,138,113,0.03)]'
        }`}>
          <input {...getInputProps()} />
          <p className="text-[rgba(176,228,204,0.4)] font-sans text-sm">{isDragActive ? '여기에 놓으세요…' : '파일을 드래그하거나 클릭하여 업로드'}</p>
          <p className="text-[rgba(176,228,204,0.2)] text-xs mt-1">이미지 · 영상 · 오디오 · PDF</p>
        </div>
        {err && <p className="text-[#ff4d6d] text-xs">{err}</p>}
      </div>

      {/* Previews */}
      {data.files.length > 0 && (
        <div className="grid grid-cols-4 gap-2.5">
          {data.files.map((file, i) => (
            <div key={i} className="relative group">
              <div className="aspect-square rounded-xl overflow-hidden bg-[#091413] border border-[rgba(64,138,113,0.2)]">
                {data.thumbnails[i] && (
                  <img src={data.thumbnails[i]} alt={file.name} className="w-full h-full object-cover opacity-50" />
                )}
                <div className="absolute inset-0 flex items-center justify-center text-xl">
                  {file.type.startsWith('image/') ? '🖼' : file.type.startsWith('video/') ? '🎬' : file.type.startsWith('audio/') ? '🎵' : '📄'}
                </div>
              </div>
              <p className="text-[rgba(176,228,204,0.3)] text-[10px] truncate mt-1 font-sans">{file.name}</p>
              <button onClick={() => removeFile(i)}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#ff4d6d]/80 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
