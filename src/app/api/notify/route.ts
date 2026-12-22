import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { email, capsuleId, capsuleTitle, unlockDate } = await req.json();

    if (!email) {
      return NextResponse.json({ ok: false, error: 'email required' }, { status: 400 });
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn('[notify] RESEND_API_KEY not set — skipping email');
      return NextResponse.json({ ok: true, skipped: true });
    }

    // Resend 무료티어: 도메인 인증 없이 사용 가능한 기본 발신자
    // 커스텀 도메인이 있으면 EMAIL_FROM 환경변수에 설정
    const fromAddress = process.env.EMAIL_FROM || 'CHRONOVAULT <onboarding@resend.dev>';

    const html = `<!DOCTYPE html>
<html lang="ko">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#091413;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;padding:40px 20px;">
    <tr><td>
      <div style="text-align:center;margin-bottom:32px;">
        <span style="font-family:monospace;font-size:13px;letter-spacing:0.2em;color:#408A71;">CHRONOVAULT</span>
      </div>
      <div style="background:#0d2019;border:1px solid #285A48;border-radius:16px;padding:32px;">
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#B0E4CC;">타임캡슐이 개봉되었습니다</h1>
        <p style="margin:0 0 24px;font-size:14px;color:#6aad8e;">${unlockDate || ''}</p>
        <div style="background:#091413;border:1px solid #285A48;border-radius:10px;padding:20px;margin-bottom:24px;">
          <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#408A71;">캡슐 제목</p>
          <p style="margin:0;font-size:16px;font-weight:600;color:#B0E4CC;">${capsuleTitle || `캡슐 #${capsuleId}`}</p>
        </div>
        <p style="margin:0;font-size:13px;color:#6aad8e;line-height:1.6;">
          블록체인에 봉인된 타임캡슐이 열렸습니다.<br>
          앱에 접속하여 내용을 확인하세요.
        </p>
      </div>
      <p style="margin:24px 0 0;text-align:center;font-size:11px;color:#285A48;">
        CHRONOVAULT — On-chain Time Capsule
      </p>
    </td></tr>
  </table>
</body>
</html>`;

    console.log('[notify] Sending to:', email, '/ from:', fromAddress);

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [email],
        subject: `타임캡슐 #${capsuleId}이(가) 개봉되었습니다`,
        html,
      }),
    });

    const body = await res.json().catch(() => ({}));
    console.log('[notify] Resend response:', res.status, JSON.stringify(body));

    if (!res.ok) {
      // 흔한 실패 원인 분석
      const errMsg = (body as any)?.message || '';
      if (res.status === 403 || errMsg.includes('domain') || errMsg.includes('sender')) {
        console.error('[notify] ❌ 발신자 도메인 미인증. onboarding@resend.dev는 Resend 계정 이메일로만 발송 가능. EMAIL_FROM 환경변수에 인증된 도메인 주소를 설정하세요.');
      }
      return NextResponse.json({ ok: false, error: body }, { status: 500 });
    }

    console.log('[notify] ✅ Email sent to', email, '/ id:', (body as any).id);
    return NextResponse.json({ ok: true, id: (body as any).id });
  } catch (err: any) {
    console.error('[notify] Error:', err.message);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
