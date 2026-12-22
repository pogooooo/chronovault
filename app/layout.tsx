import './style.css';
export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'ChronoVault · 타임캡슐',
  description: '편지와 사진을 담아, 정해진 시간에 엽니다.',
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
