/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: [
    '@matchly/types',
    '@matchly/core',
    '@matchly/db',
    'qrcode.react',
  ],
};

export default nextConfig;
