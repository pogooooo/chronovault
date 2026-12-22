import { NextRequest, NextResponse } from 'next/server';

export function proxy(req: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const policy = [
    "default-src 'none'",
    "script-src 'nonce-" + nonce + "' 'strict-dynamic'" + (dev ? " 'unsafe-eval'" : ''),
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    'media-src blob:',
    "connect-src 'self'" + (dev ? ' ws://127.0.0.1:* ws://localhost:*' : ''),
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
  const h = new Headers(req.headers);
  h.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers: h } });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/'] };
