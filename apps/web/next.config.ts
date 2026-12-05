import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  transpilePackages: ['@capechain/chain'],
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

export default nextConfig;
