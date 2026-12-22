import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from 'react-hot-toast';

export const metadata: Metadata = {
  title: 'CHRONOVAULT',
  description: '기억을 블록체인에 영구 봉인하세요. 개봉 날짜 전까지 그 누구도 열 수 없습니다.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500;700;900&family=Orbitron:wght@400;600;700;900&family=JetBrains+Mono:wght@300;400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: '#0d2019',
              border: '1px solid rgba(64,138,113,0.3)',
              color: '#B0E4CC',
              fontFamily: "'Noto Sans KR', sans-serif",
              fontSize: '13px',
              borderRadius: '10px',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            },
            success: { iconTheme: { primary: '#408A71', secondary: '#0d2019' } },
            error:   { iconTheme: { primary: '#ff4d6d', secondary: '#0d2019' } },
          }}
        />
      </body>
    </html>
  );
}
