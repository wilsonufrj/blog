export const blogName = "Wilson's Blog"

export type Category = 'artigo' | 'experimento'

export const categories: Record<Category, string> = {
  artigo: 'Artigo',
  experimento: 'Experimento',
}

export interface PostFields {
  title: string
  subtitle: string
  intro: string
  category: Category
  cover?: string
}

export interface PostSummary extends PostFields {
  slug: string
  date: string
  readMinutes: number
}

export interface Post extends PostFields {
  slug: string
  date: string
  markdown: string
}

export const emptyPost: PostFields = { title: '', subtitle: '', intro: '', category: 'artigo', cover: '' }

export function formatDate(date: string) {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo',
  }).formatToParts(new Date(date))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value
  return `${get('day')} ${get('month')?.replace('.', '')} ${get('year')}`
}

export async function api<T>(path: string, options?: { method: string; data?: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: options?.method,
    ...(options?.data !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.data),
    }),
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('O servidor do blog está indisponível no momento.')
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.')
  return data as T
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
}
