/** @type {import('next').NextConfig} */
const nextConfig = {
  // 忽略 ESLint 检查
  eslint: {
    ignoreDuringBuilds: true,
  },
  // 忽略 TypeScript 类型检查
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
