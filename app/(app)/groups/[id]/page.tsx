import ClientRoute from './client'

export function generateStaticParams() {
  return ['g1'].map((id) => ({ id }))
}

export default function Route() {
  return <ClientRoute />
}
