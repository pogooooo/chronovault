import { useState, useEffect } from 'react';
import { Download, Paperclip, Trash2 } from 'lucide-react';
import { type Attachment, decode, size, fileSize } from '../lib/attachments';

function AttachmentRow({
  file,
  remove,
  reading,
}: {
  file: Attachment;
  remove?: () => void;
  reading?: boolean;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const type = file.type === 'application/pdf' ? 'application/octet-stream' : file.type;
    const next = URL.createObjectURL(new Blob([decode(file.data)], { type }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div className={'attachment' + (reading ? ' reading' : '')}>
      {url && file.type.startsWith('image/') ? (
        <img className="preview" alt={file.name} src={url} />
      ) : (
        <Paperclip aria-hidden size={17} />
      )}
      <span>
        <b>{file.name}</b>
        <small>{fileSize(size(file.data))}</small>
      </span>
      {remove && (
        <button type="button" onClick={remove} aria-label={file.name + ' 삭제'}>
          <Trash2 size={16} />
        </button>
      )}
      {reading && url && (
        <a href={url} download={file.name} aria-label={file.name + ' 저장'}>
          <Download size={17} />
          저장
        </a>
      )}
      {reading && url && file.type.startsWith('video/') && (
        <video src={url} aria-label={file.name} controls playsInline preload="metadata" />
      )}
      {reading && url && file.type.startsWith('audio/') && (
        <audio src={url} aria-label={file.name} controls preload="metadata" />
      )}
    </div>
  );
}
export default function Attachments({
  files,
  remove,
  reading,
}: {
  files?: Attachment[];
  remove?: (i: number) => void;
  reading?: boolean;
}) {
  if (!files?.length) return null;
  return (
    <div className="attachments">
      {files.map((f, i) => (
        <AttachmentRow
          key={i + '-' + f.name}
          file={f}
          reading={reading}
          remove={remove ? () => remove(i) : undefined}
        />
      ))}
      {reading && files.some((f) => f.type === 'application/pdf') && (
        <p className="hint">PDF는 저장 후 확인하세요. 신뢰하는 발신자의 파일만 열어 주세요.</p>
      )}
    </div>
  );
}
