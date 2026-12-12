import { beforeEach, describe, expect, it } from 'vitest'
import { KEYS, resetDB } from './db'
import { write } from '@/lib/storage'
import {
  countAvailable, createListing, formatPrice, getItem, listItems, removeListing, setSold, updateListing,
} from './marketplace.service'

beforeEach(() => {
  localStorage.clear()
  resetDB()
  // Start from an empty board so the counts below are about this test's own listings.
  write(KEYS.marketplace, [])
})

describe('marketplace', () => {
  it('creates a listing with a photo and a price', async () => {
    const item = await createListing('u1', { title: 'دراجة هوائية', price: '2500', category: 'أثاث', image: 'data:image/png;base64,xx' })
    expect(item.status).toBe('available')
    expect(item.price).toBe(2500)
    expect(item.image).toBe('data:image/png;base64,xx')
    expect(getItem(item.id)?.title).toBe('دراجة هوائية')
  })

  it('rejects a listing without a title or with a zero price', async () => {
    await expect(createListing('u1', { title: 'ab', price: 100 })).rejects.toThrow()
    await expect(createListing('u1', { title: 'حاجة للبيع', price: 0 })).rejects.toThrow()
    await expect(createListing('u1', { title: 'حاجة للبيع', price: 'abc' })).rejects.toThrow()
  })

  it('filters by category, seller and search text', async () => {
    await createListing('u1', { title: 'موبايل قديم', price: 900, category: 'إلكترونيات' })
    await createListing('u2', { title: 'كرسي خشب', price: 400, category: 'أثاث' })
    expect(listItems({ category: 'أثاث' })).toHaveLength(1)
    expect(listItems({ sellerId: 'u1' })).toHaveLength(1)
    expect(listItems({ query: 'موبايل' })[0].title).toBe('موبايل قديم')
  })

  it('marks a listing sold and puts it after the available ones', async () => {
    const first = await createListing('u1', { title: 'تابلت', price: 3000 })
    const second = await createListing('u2', { title: 'شاشة', price: 1200 })
    const sold = await setSold('u1', first.id, true)
    expect(sold.status).toBe('sold')
    expect(sold.soldAt).toBeTruthy()
    const order = listItems().map((item) => item.id)
    expect(order.indexOf(second.id)).toBeLessThan(order.indexOf(first.id))
    expect(countAvailable()).toBeGreaterThan(0)
  })

  it('only lets the owner change or delete a listing', async () => {
    const item = await createListing('u1', { title: 'ساعة', price: 700 })
    await expect(setSold('u2', item.id, true)).rejects.toThrow()
    await expect(updateListing('u2', item.id, { title: 'ساعة تانية', price: 800 })).rejects.toThrow()
    await expect(removeListing('u2', item.id)).rejects.toThrow()
    await removeListing('u1', item.id)
    expect(getItem(item.id)).toBeNull()
  })

  it('formats the price in the language currency style', async () => {
    const item = await createListing('u1', { title: 'كتاب', price: 150 })
    expect(formatPrice(item, 'en')).toContain('150')
    expect(formatPrice(item, 'ar')).toContain('١٥٠')
  })
})
