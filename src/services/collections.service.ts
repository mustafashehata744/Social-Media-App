import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { getPost } from './posts.service'
import type { Collection, Post } from '@/types'

const MAX_NAME = 40

function all(): Collection[] {
  ensureDB()
  return read<Collection[]>(KEYS.collections, [])
}

export function listCollections(userId: string): Collection[] {
  return all()
    .filter((collection) => collection.userId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function createCollection(userId: string, name: string): Promise<Collection> {
  const clean = name.trim().slice(0, MAX_NAME)
  if (!clean) throw new Error(pick('اكتب اسمًا للمجموعة', 'Give the collection a name'))
  const existing = all()
  if (existing.some((item) => item.userId === userId && item.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error(pick('عندك مجموعة بنفس الاسم بالفعل', 'You already have a collection with that name'))
  }
  await delay(120)
  const collection: Collection = {
    id: uid('col'),
    userId,
    name: clean,
    postIds: [],
    createdAt: new Date().toISOString(),
  }
  write(KEYS.collections, [...existing, collection])
  return collection
}

export async function renameCollection(userId: string, collectionId: string, name: string): Promise<Collection> {
  const clean = name.trim().slice(0, MAX_NAME)
  if (!clean) throw new Error(pick('اكتب اسمًا للمجموعة', 'Give the collection a name'))
  const existing = all()
  const target = existing.find((item) => item.id === collectionId && item.userId === userId)
  if (!target) throw new Error(pick('المجموعة غير موجودة', 'Collection not found'))
  if (existing.some((item) => item.id !== collectionId && item.userId === userId && item.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error(pick('عندك مجموعة بنفس الاسم بالفعل', 'You already have a collection with that name'))
  }
  await delay(120)
  target.name = clean
  write(KEYS.collections, existing)
  return target
}

/** Removes the collection only. Saved posts stay in the account. */
export async function deleteCollection(userId: string, collectionId: string): Promise<void> {
  const existing = all()
  const target = existing.find((item) => item.id === collectionId && item.userId === userId)
  if (!target) return
  await delay(120)
  write(KEYS.collections, existing.filter((item) => item.id !== collectionId))
}

export async function addPostToCollection(userId: string, collectionId: string, postId: string): Promise<void> {
  const existing = all()
  const target = existing.find((item) => item.id === collectionId && item.userId === userId)
  if (!target) throw new Error(pick('المجموعة غير موجودة', 'Collection not found'))
  if (target.postIds.includes(postId)) return
  await delay(80)
  target.postIds = [...target.postIds, postId]
  write(KEYS.collections, existing)
}

export async function removePostFromCollection(userId: string, collectionId: string, postId: string): Promise<void> {
  const existing = all()
  const target = existing.find((item) => item.id === collectionId && item.userId === userId)
  if (!target) return
  await delay(80)
  target.postIds = target.postIds.filter((id) => id !== postId)
  write(KEYS.collections, existing)
}

export function collectionsContaining(userId: string, postId: string): Collection[] {
  return listCollections(userId).filter((collection) => collection.postIds.includes(postId))
}

export function getCollectionPosts(collection: Collection): Post[] {
  return collection.postIds
    .map((id) => getPost(id))
    .filter((post): post is Post => !!post)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
