import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import type { MarketplaceItem, MarketplaceStatus } from '@/types'

export const MARKET_CATEGORIES = ['إلكترونيات', 'أثاث', 'ملابس', 'سيارات', 'كتب', 'خدمات', 'أخرى']

export const CATEGORY_EN: Record<string, string> = {
  'إلكترونيات': 'Electronics',
  'أثاث': 'Furniture',
  'ملابس': 'Clothing',
  'سيارات': 'Cars',
  'كتب': 'Books',
  'خدمات': 'Services',
  'أخرى': 'Other',
}

const MAX_TITLE = 80
const MAX_DESCRIPTION = 600
const MAX_PRICE = 1_000_000

export function categoryLabel(category: string, language: 'ar' | 'en'): string {
  return language === 'ar' ? category : CATEGORY_EN[category] ?? category
}

function all(): MarketplaceItem[] {
  ensureDB()
  return read<MarketplaceItem[]>(KEYS.marketplace, [])
}

export interface ListingInput {
  title: string
  description?: string
  price: number | string
  category?: string
  image?: string
  currency?: MarketplaceItem['currency']
}

function clean(input: ListingInput): { title: string; description: string; price: number; category: string; currency: MarketplaceItem['currency'] } {
  const title = input.title.trim()
  if (title.length < 3) throw new Error(pick('اكتب عنوان للإعلان (٣ حروف على الأقل)', 'Give the listing a title (at least 3 characters)'))
  if (title.length > MAX_TITLE) throw new Error(pick(`العنوان أطول من ${MAX_TITLE} حرف`, `The title is longer than ${MAX_TITLE} characters`))
  const price = typeof input.price === 'number' ? input.price : Number(input.price.replace(/[^\d.]/g, ''))
  if (!Number.isFinite(price) || price <= 0) throw new Error(pick('اكتب سعر صحيح أكبر من صفر', 'Enter a price greater than zero'))
  if (price > MAX_PRICE) throw new Error(pick('السعر كبير أوي', 'That price is too high'))
  const category = (input.category ?? MARKET_CATEGORIES[0]).trim() || MARKET_CATEGORIES[0]
  return {
    title,
    description: (input.description ?? '').trim().slice(0, MAX_DESCRIPTION),
    price: Math.round(price * 100) / 100,
    category,
    currency: input.currency ?? 'EGP',
  }
}

export function listItems(options: { category?: string; status?: MarketplaceStatus; sellerId?: string; query?: string } = {}): MarketplaceItem[] {
  const query = options.query?.trim().toLowerCase() ?? ''
  return all()
    .filter((item) => (options.category ? item.category === options.category : true))
    .filter((item) => (options.status ? item.status === options.status : true))
    .filter((item) => (options.sellerId ? item.sellerId === options.sellerId : true))
    .filter((item) => (query
      ? item.title.toLowerCase().includes(query) || item.description.toLowerCase().includes(query)
      : true))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'available' ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })
}

export function getItem(id: string): MarketplaceItem | null {
  return all().find((item) => item.id === id) ?? null
}

export function countAvailable(): number {
  return all().filter((item) => item.status === 'available').length
}

export async function createListing(sellerId: string, input: ListingInput): Promise<MarketplaceItem> {
  const values = clean(input)
  await delay(160)
  const item: MarketplaceItem = {
    id: uid('mk'),
    sellerId,
    title: values.title,
    description: values.description,
    price: values.price,
    currency: values.currency,
    category: values.category,
    image: input.image,
    status: 'available',
    createdAt: new Date().toISOString(),
  }
  write(KEYS.marketplace, [item, ...all()])
  return item
}

export async function updateListing(sellerId: string, itemId: string, input: ListingInput): Promise<MarketplaceItem> {
  const items = all()
  const existing = items.find((item) => item.id === itemId)
  if (!existing) throw new Error(pick('الإعلان غير موجود', 'Listing not found'))
  if (existing.sellerId !== sellerId) throw new Error(pick('مش إعلانك عشان تعدله', 'This listing is not yours to edit'))
  const values = clean(input)
  await delay(140)
  const updated: MarketplaceItem = { ...existing, ...values, image: input.image ?? existing.image }
  write(KEYS.marketplace, items.map((item) => (item.id === itemId ? updated : item)))
  return updated
}

export async function setSold(sellerId: string, itemId: string, sold = true): Promise<MarketplaceItem> {
  const items = all()
  const existing = items.find((item) => item.id === itemId)
  if (!existing) throw new Error(pick('الإعلان غير موجود', 'Listing not found'))
  if (existing.sellerId !== sellerId) throw new Error(pick('مش إعلانك عشان تغيّر حالته', 'This listing is not yours'))
  await delay(120)
  const updated: MarketplaceItem = {
    ...existing,
    status: sold ? 'sold' : 'available',
    soldAt: sold ? new Date().toISOString() : undefined,
  }
  write(KEYS.marketplace, items.map((item) => (item.id === itemId ? updated : item)))
  return updated
}

export async function removeListing(sellerId: string, itemId: string): Promise<void> {
  const items = all()
  const existing = items.find((item) => item.id === itemId)
  if (!existing) throw new Error(pick('الإعلان غير موجود', 'Listing not found'))
  if (existing.sellerId !== sellerId) throw new Error(pick('مش إعلانك عشان تحذفه', 'This listing is not yours to delete'))
  await delay(120)
  write(KEYS.marketplace, items.filter((item) => item.id !== itemId))
}

export function formatPrice(item: Pick<MarketplaceItem, 'price' | 'currency'>, language: 'ar' | 'en'): string {
  return new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
    style: 'currency',
    currency: item.currency,
    maximumFractionDigits: item.price % 1 === 0 ? 0 : 2,
  }).format(item.price)
}
