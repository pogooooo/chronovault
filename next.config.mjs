/** @type {import('next').NextConfig} */
// Cloudflare Pages 빌드(NEXT_OUTPUT=export)일 때만 정적 export.
// Vercel 등 일반 배포에서는 undefined → API 라우트 정상 작동.
const isStaticExport = process.env.NEXT_OUTPUT === 'export';

const nextConfig = {
  output: isStaticExport ? 'export' : undefined,
  trailingSlash: isStaticExport ? true : false, // Cloudflare Pages 경로 호환
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        url: false,
        zlib: false,
        http: false,
        https: false,
        assert: false,
        os: false,
        path: false,
        'pino-pretty': false,
      };
    }
    return config;
  },
  images: {
    unoptimized: isStaticExport, // 정적 export(Cloudflare)일 때만 비활성화, Vercel은 최적화 사용
    remotePatterns: [
      { hostname: 'ipfs.io' },
      { hostname: 'gateway.pinata.cloud' },
    ],
  },
};

export default nextConfig;
