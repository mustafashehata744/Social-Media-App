/** The app is served from a sub-path on GitHub Pages, so every asset URL needs the prefix. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '/'
export const IS_TEST = process.env.NODE_ENV === 'test'
