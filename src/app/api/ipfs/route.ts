import { NextRequest, NextResponse } from 'next/server';

// PINATA_JWT는 서버사이드 전용 — 클라이언트 번들에 노출 안 됨
const PINATA_JWT = process.env.PINATA_JWT || '';

export async function POST(req: NextRequest) {
  if (!PINATA_JWT) {
    return NextResponse.json({ ok: false, error: 'PINATA_JWT not configured' }, { status: 500 });
  }

  try {
    const data = await req.json();

    const res = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${PINATA_JWT}`,
      },
      body: JSON.stringify({
        pinataContent: data,
        pinataMetadata: { name: `chronovault-capsule-${Date.now()}` },
        pinataOptions: { cidVersion: 1 },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[ipfs] Pinata error:', res.status, err);
      return NextResponse.json({ ok: false, error: err }, { status: 500 });
    }

    const json = await res.json();
    console.log('[ipfs] Uploaded CID:', json.IpfsHash);
    return NextResponse.json({ ok: true, cid: json.IpfsHash });
  } catch (err: any) {
    console.error('[ipfs] Error:', err.message);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
