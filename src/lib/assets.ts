import { BASE_PATH } from '@/lib/env'

/** Demo photos ship in /public/img, so they keep a stable URL across builds. */
export const demoAvatar = (index: number) => `${BASE_PATH}img/demo-avatar-${index}.jpg`
export const demoAvatars = [1, 2, 3, 4, 5, 6, 7, 8].map(demoAvatar)

/** Facebook's own reaction artwork, stored in the repo so nothing is hot-linked. */
export const reactionIcon = (kind: string) =>
  `${BASE_PATH}img/reactions/${kind}.${kind === 'care' ? 'svg' : 'png'}`
