const PINATA_JWT = process.env.PINATA_JWT || '';
const PINATA_GATEWAY = 'https://gateway.pinata.cloud/ipfs';

// localStorage key prefix for demo mode (when no Pinata credentials)
const LOCAL_KEY = 'chronovault_ipfs_';

export interface EncryptedCapsulePayload {
  title: string;
  text: string;
  mediaFiles: Array<{ name: string; type: string; encryptedData: string }>;
  encryptedSymmetricKey: string;
  accessControlConditions: object;
  createdAt: number;
  version: '1.0';
}

// Simple deterministic hash for local CID generation
function simpleHash(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h) ^ str.charCodeAt(i);
    h = h >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function generateLocalCID(data: object): string {
  const json = JSON.stringify(data);
  const hash = simpleHash(json + Date.now().toString());
  return `local_${hash}`;
}

function isPinataConfigured(): boolean {
  return typeof window === 'undefined'
    ? !!PINATA_JWT
    : !!(process.env.NEXT_PUBLIC_PINATA_API_KEY);
}

// ── Upload ────────────────────────────────────────────────

export async function uploadToIPFS(data: object): Promise<string> {
  // 브라우저 환경: 서버 API 라우트를 통해 Pinata 업로드
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/ipfs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (res.ok && json.cid) {
        console.info('[IPFS] Uploaded via API, CID:', json.cid);
        return json.cid;
      }
      console.warn('[IPFS] API upload failed:', json.error, '→ localStorage 폴백');
    } catch (e) {
      console.warn('[IPFS] API 요청 실패 → localStorage 폴백', e);
    }

    // 폴백: localhost 개발환경 또는 Pinata 미설정 시
    const cid = generateLocalCID(data);
    const serialized = JSON.stringify(data);
    try {
      localStorage.setItem(LOCAL_KEY + cid, serialized);
      console.info('[IPFS Demo] Stored locally with CID:', cid);
      return cid;
    } catch {
      clearOldLocalEntries();
      try {
        localStorage.setItem(LOCAL_KEY + cid, serialized);
        return cid;
      } catch {
        throw new Error('저장 공간이 부족합니다. 브라우저 저장소를 정리 후 다시 시도하세요.');
      }
    }
  }

  // 서버 환경: 직접 Pinata 호출
  if (PINATA_JWT) {
    return uploadToPinata(data);
  }

  throw new Error('No IPFS storage available. Set PINATA_JWT in .env.local');
}

async function uploadToPinata(data: object): Promise<string> {
  const body = JSON.stringify({
    pinataContent: data,
    pinataMetadata: { name: `chronovault-capsule-${Date.now()}` },
    pinataOptions: { cidVersion: 1 },
  });

  const res = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${PINATA_JWT}`,
    },
    body,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`IPFS upload failed: ${err}`);
  }

  const json = await res.json();
  return json.IpfsHash as string;
}

function clearOldLocalEntries() {
  const keys = Object.keys(localStorage).filter(k => k.startsWith(LOCAL_KEY));
  // Remove oldest half
  keys.slice(0, Math.ceil(keys.length / 2)).forEach(k => localStorage.removeItem(k));
}

// ── Fetch ─────────────────────────────────────────────────

export async function fetchFromIPFS(cid: string): Promise<EncryptedCapsulePayload> {
  // Local CID (demo mode)
  if (cid.startsWith('local_')) {
    if (typeof window === 'undefined') throw new Error('Local CID not accessible server-side');
    const raw = localStorage.getItem(LOCAL_KEY + cid);
    if (!raw) throw new Error(`Local capsule data not found (CID: ${cid}). データ may have been cleared.`);
    return JSON.parse(raw);
  }

  // Real IPFS via Pinata gateway (or public gateway)
  const gateways = [
    `${PINATA_GATEWAY}/${cid}`,
    `https://ipfs.io/ipfs/${cid}`,
    `https://cloudflare-ipfs.com/ipfs/${cid}`,
  ];

  for (const url of gateways) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) return res.json();
    } catch {}
  }

  throw new Error(`Failed to fetch IPFS data for CID: ${cid}`);
}

// ── Utilities ─────────────────────────────────────────────

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function generateMosaicThumbnail(file: File): Promise<string> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;

    if (file.type.startsWith('image/')) {
      const img = new Image();
      img.onload = () => {
        ctx.filter = 'blur(8px) brightness(0.4)';
        ctx.drawImage(img, 0, 0, 80, 80);
        resolve(canvas.toDataURL('image/jpeg', 0.5));
      };
      img.onerror = () => {
        drawFallbackMosaic(ctx);
        resolve(canvas.toDataURL('image/jpeg', 0.5));
      };
      img.src = URL.createObjectURL(file);
    } else {
      drawFallbackMosaic(ctx);
      resolve(canvas.toDataURL('image/jpeg', 0.5));
    }
  });
}

function drawFallbackMosaic(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#0a1628';
  ctx.fillRect(0, 0, 80, 80);
  ctx.fillStyle = '#00f5ff22';
  for (let i = 0; i < 20; i++) {
    ctx.fillRect(
      Math.random() * 80, Math.random() * 80,
      Math.random() * 20 + 4, Math.random() * 20 + 4
    );
  }
}
