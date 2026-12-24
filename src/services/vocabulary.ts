import { safeHttpsUrl } from './daily'

const STORAGE_KEY = 'fluento-vocabulary-v1'

export interface SavedVocabulary {
  word: string
  phonetic: string
  meaning: string
  example: string
  sourceTitle: string
  sourceUrl?: string
  savedAt: string
}

export type NewVocabulary = Omit<SavedVocabulary, 'word' | 'savedAt'> & { word: string }

function normalizeWord(word: string) {
  return word.trim().toLowerCase()
}

export function vocabularyWordFromSelection(selection: string) {
  const word = selection.trim().toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
  return /^[a-z]+(?:['-][a-z]+)*$/.test(word) ? word : ''
}

function isSavedVocabulary(item: unknown): item is SavedVocabulary {
  if (!item || typeof item !== 'object') return false
  const word = item as Partial<SavedVocabulary>
  return typeof word.word === 'string'
    && Boolean(word.word.trim())
    && typeof word.phonetic === 'string'
    && typeof word.meaning === 'string'
    && typeof word.example === 'string'
    && typeof word.sourceTitle === 'string'
    && typeof word.savedAt === 'string'
    && (!word.sourceUrl || Boolean(safeHttpsUrl(word.sourceUrl)))
}

export function loadVocabulary(): SavedVocabulary[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as unknown
    if (!Array.isArray(stored)) return []
    return stored.filter(isSavedVocabulary).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  } catch {
    return []
  }
}

export function hasVocabulary(word: string) {
  const normalized = normalizeWord(word)
  return loadVocabulary().some(item => normalizeWord(item.word) === normalized)
}

export function saveVocabulary(input: NewVocabulary): SavedVocabulary | null {
  const word = normalizeWord(input.word)
  if (!word || !/^[a-z][a-z'-]*$/.test(word)) return null
  const entry: SavedVocabulary = {
    ...input,
    word,
    sourceUrl: safeHttpsUrl(input.sourceUrl) || undefined,
    savedAt: new Date().toISOString(),
  }
  const words = loadVocabulary().filter(item => normalizeWord(item.word) !== word)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...words]))
    return entry
  } catch {
    return null
  }
}

export function removeVocabulary(word: string) {
  const normalized = normalizeWord(word)
  const words = loadVocabulary().filter(item => normalizeWord(item.word) !== normalized)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(words))
    return true
  } catch {
    return false
  }
}
