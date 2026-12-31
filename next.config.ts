import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from 'next/constants';
import { getVoteTokenPepper } from './src/lib/security/tokens';

// Nilai NEXT_PUBLIC_ ditanam saat build: ganti project Supabase berarti build ulang.
const supabaseOrigin = URL.canParse(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  : '';

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // next dev mencetak argumen Server Action ke terminal: token pemilih dan pilihannya.
  logging: { serverFunctions: false },
  experimental: {
    // Batas foto (4 MB) ada di src/lib/security/photoLimits.ts.
    serverActions: { bodySizeLimit: '4.5mb' },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async rewrites() {
    if (!supabaseOrigin) return [];
    return [
      {
        source: '/foto/:path*',
        destination: `${supabaseOrigin}/storage/v1/object/public/candidate-photos/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default function config(phase: string): NextConfig {
  // Cek saat server start (dev, dev:lan, start), bukan saat build:
  // server tanpa pepper valid tidak boleh menerbitkan atau memverifikasi token.
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) {
    getVoteTokenPepper();
  }
  return nextConfig;
}
