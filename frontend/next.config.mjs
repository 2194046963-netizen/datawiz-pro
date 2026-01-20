/** @type {import('next').NextConfig} */
const nextConfig = {
  // 1. 忽略 ESLint 报错，强制打包
  eslint: {
    ignoreDuringBuilds: true,
  },
  // 2. 忽略 TypeScript 类型报错，强制打包
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
