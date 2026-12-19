import { getAIToken } from './turnstile'
import type { AssistantContext } from '@/lib/assistant'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

/** A token is optional: the assistant answers even when the challenge is slow or blocked. */
let cachedToken: { value: string; at: number } | null = null

export async function warmAssistantToken(): Promise<void> {
  if (cachedToken && Date.now() - cachedToken.at < 200_000) return
  const token = await getAIToken(6000)
  if (token) cachedToken = { value: token, at: Date.now() }
}

async function tokenForRequest(): Promise<string | null> {
  if (cachedToken && Date.now() - cachedToken.at < 200_000) return cachedToken.value
  const token = await Promise.race([
    getAIToken(4000),
    new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), 1200) }),
  ])
  if (token) cachedToken = { value: token, at: Date.now() }
  return token
}

export interface StreamRequest {
  messages: ChatTurn[]
  context?: AssistantContext
  mode?: 'chat' | 'explain'
  signal?: AbortSignal
  onDelta?: (delta: string, full: string) => void
}

/** Only a server-side proxy URL is supported. Provider keys never reach the browser. */
const AI_API_URL = (process.env.NEXT_PUBLIC_AI_API_URL || '') as string
export const AI_NOT_CONFIGURED = 'AI_NOT_CONFIGURED'

const NOT_CONFIGURED_MESSAGE = 'المساعد مش متاح في النسخة دي.'

interface StreamChunk { delta?: string; done?: boolean; error?: { message?: string } }

/**
 * Streams one answer from the assistant. Deltas arrive as the model writes them, so the
 * reply appears immediately instead of after a long wait.
 */
export async function streamAssistant(request: StreamRequest): Promise<string> {
  if (!AI_API_URL) throw new Error(AI_NOT_CONFIGURED)
  const token = await tokenForRequest()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['X-Turnstile-Token'] = token

  const response = await fetch(AI_API_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: request.messages,
      context: request.context,
      mode: request.mode ?? 'chat',
    }),
    signal: request.signal,
  })

  if (!response.ok) {
    let message = 'المساعد مش قادر يرد دلوقتي. جرّب تاني.'
    try {
      const payload = await response.json() as { error?: { message?: string } }
      if (payload?.error?.message) message = payload.error.message
    } catch {
      // keep the default message
    }
    throw new Error(message)
  }
  if (!response.body) throw new Error('المساعد مش قادر يرد دلوقتي. جرّب تاني.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() ?? ''
    for (const part of parts) {
      const line = part.split('\n').find((item) => item.startsWith('data:'))
      if (!line) continue
      const payload = line.slice(5).trim()
      if (!payload) continue
      let chunk: StreamChunk
      try {
        chunk = JSON.parse(payload) as StreamChunk
      } catch {
        continue
      }
      if (chunk.error?.message) throw new Error(chunk.error.message)
      if (chunk.delta) {
        full += chunk.delta
        request.onDelta?.(chunk.delta, full)
      }
      if (chunk.done) return full.trim()
    }
  }
  return full.trim()
}

/** One-shot helper for the composer actions: the whole answer, no UI updates. */
async function requestAI(instruction: string, prompt: string): Promise<string> {
  try {
    return await streamAssistant({ messages: [{ role: 'user', content: `${instruction}\n\n${prompt}` }] })
  } catch (error) {
    if (error instanceof Error && error.message === AI_NOT_CONFIGURED) throw new Error(NOT_CONFIGURED_MESSAGE, { cause: error })
    throw error
  }
}

/** A short Egyptian-Arabic summary of what a post is about. */
export async function explainPost(content: string, onDelta?: (delta: string, full: string) => void, signal?: AbortSignal): Promise<string> {
  return streamAssistant({
    mode: 'explain',
    messages: [{ role: 'user', content: content.slice(0, 1200) }],
    onDelta,
    signal,
  })
}

export async function generatePostIdea(topic = ''): Promise<string> {
  const clean = topic.trim()
  return requestAI(
    'You write Arabic social posts. Return exactly one post, natural modern Arabic, a clear hook, short paragraphs, no disclaimer.',
    clean ? `اقترح منشورًا جذابًا لموضوع: ${clean}` : 'اقترح فكرة منشور اجتماعي جذابة ومختلفة عن يوميات أو إنجازات أو مجتمع.',
  )
}

export async function improvePost(text: string): Promise<string> {
  if (!text.trim()) throw new Error('اكتب النص أولًا عشان أقدر أحسّنه')
  return requestAI(
    'You are a bilingual Arabic and English copy editor. Preserve the writer meaning and tone. Fix grammar and spelling, improve clarity and rhythm, and return only the improved text.',
    text.trim(),
  )
}

export async function translateText(text: string, target: 'ar' | 'en'): Promise<string> {
  if (!text.trim()) throw new Error('لا يوجد نص لترجمته')
  return requestAI(
    target === 'ar'
      ? 'Translate the text naturally into modern Arabic (MSA). Preserve names, tone, and formatting. Return only the translation.'
      : 'Translate the text naturally into clear English. Preserve names, tone, and formatting. Return only the translation.',
    text.trim(),
  )
}

export async function summarizeComments(comments: string[]): Promise<string> {
  if (comments.length === 0) return 'لا توجد تعليقات لتلخيصها بعد.'
  return requestAI(
    'Summarize a social-media comment thread accurately in Arabic: overall sentiment, recurring themes, questions, and one suggested response. Do not invent comments.',
    comments.map((comment, index) => `${index + 1}. ${comment}`).join('\n'),
  )
}

export async function suggestReplies(postContent: string): Promise<string[]> {
  const result = await requestAI(
    'Write three natural short Arabic replies to the given social post. Return each reply on a separate numbered line only. Make them distinct: supportive, thoughtful, and curious.',
    postContent.trim(),
  )
  return result
    .split(/\n/)
    .map((reply) => reply.replace(/^\s*(?:[-*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 3)
}
