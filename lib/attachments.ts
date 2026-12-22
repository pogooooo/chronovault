export const MAX_FILES = 8;
export const MAX_FILE = 10 * 1024 * 1024;
export const MAX_TOTAL = 2 * MAX_FILE;
export const MAX_BOX = 38_000_000;
export const fileTypes = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'application/pdf': 'pdf',
} as const;
export type Kind = keyof typeof fileTypes;
export type Attachment = { name: string; type: Kind; data: string };
export function encode(bytes: Uint8Array) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 24576)
    out += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return out;
}
export function decode(s: string) {
  const bytes = new Uint8Array(size(s));
  for (let i = 0, j = 0; i < s.length; i += 32768) {
    const part = atob(s.slice(i, i + 32768));
    for (let p = 0; p < part.length; p++) bytes[j++] = part.charCodeAt(p);
  }
  return bytes;
}
export function size(s: string) {
  return (3 * s.length) / 4 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0);
}
export function fileSize(n: number) {
  return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
}
export function validateLimits(lengths: number[]) {
  if (
    lengths.length > MAX_FILES ||
    lengths.some((n) => !Number.isSafeInteger(n) || n <= 0 || n > MAX_FILE) ||
    lengths.reduce((a, b) => a + b, 0) > MAX_TOTAL
  )
    throw Error('첨부는 최대 8개, 파일당 10 MB, 합계 20 MB까지 가능해요.');
}
export function matches(type: Kind, h: string) {
  const riff = h.startsWith('RIFF') && h.length >= 12;
  const mp4 = h.slice(4, 8) === 'ftyp';
  switch (type) {
    case 'image/png':
      return h.startsWith('\x89PNG\r\n\x1a\n');
    case 'image/jpeg':
      return h.startsWith('\xff\xd8\xff');
    case 'image/webp':
      return riff && h.slice(8, 12) === 'WEBP';
    case 'application/pdf':
      return /^%PDF-[12]\.[0-9]/.test(h);
    case 'video/mp4':
    case 'video/quicktime':
    case 'audio/mp4':
      return mp4;
    case 'video/webm':
    case 'audio/webm':
      return h.startsWith('\x1a\x45\xdf\xa3') && h.includes('webm');
    case 'audio/ogg':
      return h.startsWith('OggS');
    case 'audio/wav':
      return riff && h.slice(8, 12) === 'WAVE';
    case 'audio/mpeg':
      return h.startsWith('ID3') || (h.charCodeAt(0) === 255 && (h.charCodeAt(1) & 0xe0) === 0xe0);
    default:
      return false;
  }
}
export function safeName(raw: string, type: Kind) {
  const base = raw
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/\./g, '_')
    .trim()
    .slice(0, 100)
    .trimEnd();
  return (base || 'attachment') + '.' + fileTypes[type];
}
export function validateAttachments(files: Attachment[]) {
  if (!Array.isArray(files) || files.length > MAX_FILES) throw Error('첨부 목록이 올바르지 않아요.');
  const sizes = files.map((f) => {
    if (
      !f ||
      typeof f.type !== 'string' ||
      !Object.hasOwn(fileTypes, f.type) ||
      typeof f.name !== 'string' ||
      f.name !== safeName(f.name, f.type) ||
      Object.keys(f).some((k) => !['type', 'data', 'name'].includes(k)) ||
      typeof f.data !== 'string' ||
      f.data.length > Math.ceil(MAX_FILE / 3) * 4 ||
      f.data.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(f.data) ||
      !matches(f.type, atob(f.data.slice(0, 1024)))
    )
      throw Error('지원하지 않거나 형식이 잘못된 첨부 파일입니다.');
    return size(f.data);
  });
  validateLimits(sizes);
}
export async function prepareFile(f: File): Promise<Attachment> {
  validateLimits([f.size]);
  const aliases: Record<string, Kind> = {
    'audio/x-wav': 'audio/wav',
    'audio/x-m4a': 'audio/mp4',
    'audio/mp3': 'audio/mpeg',
  };
  const type = (aliases[f.type] || f.type) as Kind;
  if (
    !Object.hasOwn(fileTypes, type) ||
    !matches(type, String.fromCharCode(...new Uint8Array(await f.slice(0, 768).arrayBuffer())))
  )
    throw Error('지원하지 않는 형식이거나 파일 내용이 형식과 달라요.');
  let out: Blob = f;
  let kind = type;
  if (type.startsWith('image/')) {
    const bitmap = await createImageBitmap(f).catch(() => {
      throw Error('사진을 읽을 수 없어요.');
    });
    try {
      if (bitmap.width * bitmap.height > 20000000)
        throw Error('사진 해상도를 2천만 화소 이하로 줄여 주세요.');
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      out = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error('사진 변환 실패'))), 'image/webp', 0.88),
      );
      kind = out.type as Kind;
    } finally {
      bitmap.close();
    }
  }
  const item = {
    name: safeName(f.name, kind),
    type: kind,
    data: encode(new Uint8Array(await out.arrayBuffer())),
  };
  validateAttachments([item]);
  return item;
}
