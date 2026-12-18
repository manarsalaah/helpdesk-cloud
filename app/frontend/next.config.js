/** @type {import('next').NextConfig} */
const internalApi = process.env.INTERNAL_API_URL;
const nextConfig = {
  output: 'standalone',
  async rewrites() {
    if (!internalApi) return [];
    return [{ source: '/api/:path*', destination: `${internalApi}/api/:path*` }];
  },
};
module.exports = nextConfig;
