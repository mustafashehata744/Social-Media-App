import { beforeEach, describe, expect, it } from 'vitest'
import { resetDB } from './db'
import {
  addPostToCollection, collectionsContaining, createCollection, deleteCollection, getCollectionPosts,
  listCollections, removePostFromCollection, renameCollection,
} from './collections.service'
import { createPost } from './posts.service'
import { getPost } from './posts.local'

beforeEach(() => {
  localStorage.clear()
  resetDB()
})

describe('collections.service', () => {
  it('creates a named collection and adds posts to it', async () => {
    const post = await createPost('u1', 'منشور للحفظ')
    const collection = await createCollection('u1', 'أفكار')

    await addPostToCollection('u1', collection.id, post.id)
    await addPostToCollection('u1', collection.id, post.id)

    const stored = listCollections('u1').find((item) => item.id === collection.id)
    expect(stored?.name).toBe('أفكار')
    expect(stored?.postIds).toEqual([post.id])
    expect(getCollectionPosts(stored!).map((item) => item.id)).toEqual([post.id])
    expect(collectionsContaining('u1', post.id).map((item) => item.name)).toEqual(['أفكار'])
  })

  it('refuses a duplicate name and an empty name', async () => {
    await createCollection('u1', 'للقراءة')
    await expect(createCollection('u1', 'للقراءة')).rejects.toThrow()
    await expect(createCollection('u1', '   ')).rejects.toThrow()
  })

  it('renames a collection without touching the posts', async () => {
    const post = await createPost('u1', 'منشور')
    const collection = await createCollection('u1', 'قديم')
    await addPostToCollection('u1', collection.id, post.id)

    await renameCollection('u1', collection.id, 'جديد')

    expect(listCollections('u1')[0].name).toBe('جديد')
    expect(getPost(post.id)).toBeTruthy()
  })

  it('deleting a collection keeps the posts themselves', async () => {
    const post = await createPost('u1', 'منشور مهم')
    const collection = await createCollection('u1', 'مؤقت')
    await addPostToCollection('u1', collection.id, post.id)

    await deleteCollection('u1', collection.id)

    expect(listCollections('u1')).toHaveLength(0)
    expect(getPost(post.id)?.content).toBe('منشور مهم')
  })

  it('removes one post from a collection only', async () => {
    const first = await createPost('u1', 'أول')
    const second = await createPost('u1', 'تاني')
    const collection = await createCollection('u1', 'مختلط')
    await addPostToCollection('u1', collection.id, first.id)
    await addPostToCollection('u1', collection.id, second.id)

    await removePostFromCollection('u1', collection.id, first.id)

    expect(listCollections('u1')[0].postIds).toEqual([second.id])
    expect(getPost(first.id)).toBeTruthy()
  })

  it('keeps each user’s collections separate', async () => {
    await createCollection('u1', 'خاص بأحمد')
    expect(listCollections('u2')).toHaveLength(0)
  })
})
