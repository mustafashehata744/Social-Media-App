import ClientRoute from './client'

export function generateStaticParams() {
  return ['تصميم', 'برمجة', 'سفر'].map((tag) => ({ tag }))
}

export default function Route() {
  return <ClientRoute />
}
