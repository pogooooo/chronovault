import { bodyOf, challenge, json, open, upload, notifyAuthor } from '../../../../lib/server';
export const runtime = 'nodejs';
export async function POST(req: Request, { params }: { params: Promise<{ op: string }> }) {
  const { op } = await params;
  if (!['seal', 'open', 'challenge', 'notify'].includes(op))
    return json({ error: 'Unknown operation' }, 404);
  try {
    if (op === 'seal') return json(await upload(req));
    const b = await bodyOf(req, 2000);
    if (op === 'notify') return json(await notifyAuthor(b));
    if (op === 'challenge') return json(challenge(b));
    return json(await open(b));
  } catch {
    return json(
      { error: '요청이 거절됐습니다. 허용 지갑, 서명 시각, 네트워크와 서버 설정을 확인하세요.' },
      403,
    );
  }
}
