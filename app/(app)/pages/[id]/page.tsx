import ClientRoute from './client'

export function generateStaticParams() {
  return ['pg1'].map((id) => ({ id }))
}

export default function Route() {
  return <ClientRoute />
}
