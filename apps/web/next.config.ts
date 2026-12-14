import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // The /api/v1 development rewrite to the API (port 3900) is added in P04.
};

export default nextConfig;
