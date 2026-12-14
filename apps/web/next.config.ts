import type { NextConfig } from 'next';

// Server-side build/dev configuration (never shipped to the browser).
// Development: the browser calls same-origin /api/v1 and Next proxies it to the API process.
// Production: NGINX routes /api/v1/ to the API, so no rewrite is needed unless INTERNAL_API_URL is set
// (e.g. running `next start` locally against a local API).
const apiOrigin = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:3900').replace(/\/+$/, '');
const proxyApi = process.env.NODE_ENV !== 'production' || Boolean(process.env.INTERNAL_API_URL);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Lets e2e tests run their own dev server next to a developer's (`.next` is locked per running server).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return proxyApi ? [{ source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` }] : [];
  },
};

export default nextConfig;
