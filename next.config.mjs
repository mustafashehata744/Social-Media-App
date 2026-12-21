/** @type {import('next').NextConfig} */
// GitHub Pages serves the app from a sub-path. CI sets this; the default keeps a
// plain `npm run build` correct without extra setup.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '/Social-Media-App').replace(/\/$/, '')

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  assetPrefix: `${basePath}/`,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: `${basePath}/` },
  // The app was written against the react-router API, so those imports resolve
  // to a thin adapter over the Next router instead of a second router.
  turbopack: { resolveAlias: { 'react-router-dom': './src/lib/react-router.ts' } },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      'react-router-dom': new URL('./src/lib/react-router.ts', import.meta.url).pathname,
    }
    return config
  },
}

export default nextConfig
