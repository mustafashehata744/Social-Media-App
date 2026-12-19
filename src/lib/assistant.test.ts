import { describe, expect, it } from 'vitest'
import { findSimilarPosts, normalizeText } from './assistant'
import type { Post } from '@/types'

function post(id: string, content: string, authorId = 'u1'): Post {
  return {
    id,
    authorId,
    content,
    createdAt: '2026-12-01T10:00:00.000Z',
    likes: [],
    comments: [],
    shares: 0,
  }
}

describe('normalizeText', () => {
  it('folds Arabic letter variants and drops diacritics', () => {
    expect(normalizeText('أَحْمَد يكتب')).toBe('احمد يكتب')
    expect(normalizeText('مدرسة')).toBe('مدرسه')
  })

  it('keeps hashtags and strips punctuation', () => {
    expect(normalizeText('بوست جديد #تطوير!')).toBe('بوست جديد #تطوير')
  })
})

describe('findSimilarPosts', () => {
  const target = post('p1', 'خلصت أول نسخة من تطبيق Vynk للتواصل الاجتماعي وأحتاج رأيكم في التصميم')
  const close = post('p2', 'شغال على تطبيق تواصل اجتماعي جديد ومحتاج رأيكم في التصميم', 'u2')
  const far = post('p3', 'نازل السوق أشتري خضار وفاكهة للبيت', 'u3')

  it('returns the related post and not the unrelated one', () => {
    const similar = findSimilarPosts(target, [target, close, far])
    expect(similar.map((item) => item.id)).toEqual(['p2'])
  })

  it('never returns the post itself', () => {
    expect(findSimilarPosts(target, [target]).map((item) => item.id)).toEqual([])
  })

  it('ignores posts with no shared words', () => {
    expect(findSimilarPosts(target, [far])).toEqual([])
  })
})
