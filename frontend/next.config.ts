import type { NextConfig } from 'next';
import { imageRemotePatterns } from './src/utils/imageRemotePatterns';

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: imageRemotePatterns(process.env),
    dangerouslyAllowLocalIP: process.env.NODE_ENV === 'development',
  },
};

export default nextConfig;
