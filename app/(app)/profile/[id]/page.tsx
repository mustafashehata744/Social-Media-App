import ClientRoute from './client'

export function generateStaticParams() {
  return ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10', 'u11', 'u12', 'u13', 'u14'].map((id) => ({ id }))
}

export default function Route() {
  return <ClientRoute />
}
