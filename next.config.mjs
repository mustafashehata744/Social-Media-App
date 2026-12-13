/** @type {import('next').NextConfig} */
const basePath = '/Social-Media-App'

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  assetPrefix: `${basePath}/`,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: `${basePath}/` },
  // The app was written against the react-router API, so those imports resolve
  // to a thin adapter over the Next router instead of a second router.
  turbopack: { resolveAlias: { 'react-router-dom': './src/lib/router.tsx' } },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      'react-router-dom': new URL('./src/lib/router.tsx', import.meta.url).pathname,
    }
    return config
  },
}

export default nextConfig
