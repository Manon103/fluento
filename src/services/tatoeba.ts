import { listeningSentences, writingTasks, type ListeningSentence, type WritingTask } from '../data/lessons'
import { fetchJson, isAdvancedSentence, localDateKey, prioritizeTopics, safeHttpsUrl, topicFor } from './daily'

const API_URL = 'https://api.tatoeba.org/v1/sentences'
const LISTENING_CACHE_KEY = 'fluento-tatoeba-listening-bank-v3'
const WRITING_CACHE_KEY = 'fluento-tatoeba-writing-bank-v3'
const LISTENING_SESSION_SIZE = 6
const WRITING_SESSION_SIZE = 3

interface TatoebaTranslation {
  id: number
  text: string
  owner: string | null
  script: string | null
  is_direct: boolean
  is_unapproved: boolean
}

interface TatoebaAudio {
  id: number
  author: string | null
  license: string | null
  attribution_url: string | null
  download_url: string | null
}

interface TatoebaSentence {
  id: number
  text: string
  owner: string | null
  license: string | null
  is_unapproved: boolean
  translations?: TatoebaTranslation[]
  audios?: TatoebaAudio[]
}

interface SentenceBank {
  date: string
  sentences: ListeningSentence[]
}

export interface DailyListeningResult {
  date: string
  sentences: ListeningSentence[]
  isFallback: boolean
  message?: string
}

export interface DailyWritingResult {
  date: string
  tasks: WritingTask[]
  isFallback: boolean
  message?: string
}

function mapSentence(item: TatoebaSentence): ListeningSentence | null {
  if (!item || typeof item.text !== 'string' || !item.text.trim() || item.is_unapproved) return null
  const translations = Array.isArray(item.translations) ? item.translations : []
  const approved = translations.filter(translation => translation.is_direct && !translation.is_unapproved && typeof translation.text === 'string' && translation.text.trim())
  const translation = approved.find(item => item.script === 'Hans')
  if (!translation) return null

  const audios = Array.isArray(item.audios) ? item.audios : []
  const audio = audios.find(item => safeHttpsUrl(item.download_url, 'api.tatoeba.org'))
  const audioUrl = audio ? safeHttpsUrl(audio.download_url, 'api.tatoeba.org') : ''

  return {
    text: item.text.trim(),
    translation: translation.text.trim(),
    audioUrl: audioUrl || undefined,
    topic: topicFor(`${item.text} ${translation.text}`),
    source: {
      provider: 'Tatoeba',
      sentenceId: item.id,
      sentenceUrl: `https://tatoeba.org/en/sentences/show/${item.id}`,
      sentenceOwner: typeof item.owner === 'string' ? item.owner : null,
      sentenceLicense: typeof item.license === 'string' ? item.license : null,
      translationId: translation.id,
      translationOwner: typeof translation.owner === 'string' ? translation.owner : null,
      ...(audio ? {
        audioId: audio.id,
        audioAuthor: typeof audio.author === 'string' ? audio.author : null,
        audioLicense: typeof audio.license === 'string' ? audio.license : null,
        audioAttributionUrl: safeHttpsUrl(audio.attribution_url) || undefined,
      } : {}),
    },
  }
}

function validCachedSentence(item: ListeningSentence) {
  return item
    && typeof item.text === 'string'
    && typeof item.translation === 'string'
    && item.source?.provider === 'Tatoeba'
    && safeHttpsUrl(item.source.sentenceUrl, 'tatoeba.org')
    && (!item.audioUrl || safeHttpsUrl(item.audioUrl, 'api.tatoeba.org'))
    && (!item.source.audioAttributionUrl || safeHttpsUrl(item.source.audioAttributionUrl))
}

function readBank(key: string, date = localDateKey()) {
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null') as SentenceBank | null
    if (!cached || cached.date !== date || !Array.isArray(cached.sentences) || !cached.sentences.length) return null
    if (!cached.sentences.every(validCachedSentence)) return null
    return cached
  } catch {
    return null
  }
}

function writeBank(key: string, date: string, sentences: ListeningSentence[]) {
  try {
    localStorage.setItem(key, JSON.stringify({ date, sentences }))
  } catch {
    return
  }
}

async function fetchSentenceBatch(count: number, requireAudio: boolean) {
  const minimumWords = requireAudio ? 12 : 14
  const params = new URLSearchParams({
    lang: 'eng',
    'trans:lang': 'cmn',
    'trans:is_direct': 'yes',
    'trans:is_unapproved': 'no',
    is_unapproved: 'no',
    word_count: requireAudio ? '12-24' : '14-30',
    sort: 'random',
    limit: String(Math.min(100, count * 3)),
    include: 'audios',
  })
  if (requireAudio) params.set('has_audio', 'yes')

  const payload = await fetchJson(`${API_URL}?${params}`)
  const rows = Array.isArray(payload?.data) ? payload.data : []
  const unique = new Map<number, ListeningSentence>()
  rows.forEach((item: TatoebaSentence) => {
    if (/\bTatoeba\b|\bwar\b|weapon|murder|suicide|\bgun\b|election|government|\bdied\b|\bdeath\b/i.test(item.text)) return
    const sentence = mapSentence(item)
    if (sentence && isAdvancedSentence(sentence.text, minimumWords)) unique.set(item.id, sentence)
  })
  const sentences = prioritizeTopics([...unique.values()], item => `${item.text} ${item.translation}`, `${Date.now()}-${count}`).slice(0, count)
  if (sentences.length < Math.min(count, requireAudio ? LISTENING_SESSION_SIZE : WRITING_SESSION_SIZE)) throw new Error('Not enough advanced sentences')
  return sentences
}

function selectSessionSentences(sentences: ListeningSentence[], count: number) {
  const work = sentences.filter(item => item.topic === 'work')
  const primary = sentences.filter(item => item.topic !== 'work')
  const workTarget = Math.min(work.length, count >= 6 ? 2 : 1)
  const selected = [...primary.slice(0, count - workTarget), ...work.slice(0, workTarget)]
  if (selected.length < count) {
    const remaining = sentences.filter(item => !selected.includes(item))
    selected.push(...remaining.slice(0, count - selected.length))
  }
  return selected.slice(0, count)
}

function fallbackListening(date: string): DailyListeningResult {
  return {
    date,
    sentences: listeningSentences,
    isFallback: true,
    message: 'Tatoeba 暂时无法连接，先使用内置六级长难句；下次进入会自动重试。',
  }
}

function fallbackWriting(date: string): DailyWritingResult {
  return {
    date,
    tasks: writingTasks,
    isFallback: true,
    message: 'Tatoeba 暂时无法连接，先使用内置写作题；下次进入会自动重试。',
  }
}

export async function getDailyListeningSentences(): Promise<DailyListeningResult> {
  const date = localDateKey()
  const cached = readBank(LISTENING_CACHE_KEY, date)
  if (cached) return { date, sentences: selectSessionSentences(cached.sentences, LISTENING_SESSION_SIZE), isFallback: false }
  try {
    const sentences = await fetchSentenceBatch(18, true)
    writeBank(LISTENING_CACHE_KEY, date, sentences)
    return { date, sentences: sentences.slice(0, LISTENING_SESSION_SIZE), isFallback: false }
  } catch {
    return fallbackListening(date)
  }
}

export async function getMoreListeningSentences(excludeIds: number[]): Promise<DailyListeningResult> {
  const date = localDateKey()
  const cached = readBank(LISTENING_CACHE_KEY, date)
  const available = selectSessionSentences(cached?.sentences.filter(item => !excludeIds.includes(item.source!.sentenceId)) || [], LISTENING_SESSION_SIZE)
  if (available.length) return { date, sentences: available, isFallback: false }
  try {
    const fetched = await fetchSentenceBatch(LISTENING_SESSION_SIZE + 6, true)
    const sentences = selectSessionSentences(fetched.filter(item => !excludeIds.includes(item.source!.sentenceId)), LISTENING_SESSION_SIZE)
    if (!sentences.length) throw new Error('No new sentences')
    writeBank(LISTENING_CACHE_KEY, date, [...(cached?.sentences || []), ...sentences].slice(-60))
    return { date, sentences, isFallback: false }
  } catch {
    return fallbackListening(date)
  }
}

const STOP_WORDS = new Set(['about', 'after', 'again', 'because', 'before', 'could', 'every', 'have', 'into', 'just', 'know', 'like', 'make', 'more', 'only', 'other', 'over', 'should', 'some', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'thing', 'think', 'this', 'those', 'under', 'very', 'want', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your'])

function keyPhrasesFor(text: string) {
  const words = text.match(/[A-Za-z][A-Za-z'-]*/g) || []
  const unique = [...new Set(words.map(word => word.toLowerCase()))]
  const selected = unique.filter(word => word.length >= 4 && !STOP_WORDS.has(word)).slice(0, 8)
  return selected.length >= 4 ? selected : unique.filter(word => word.length >= 3).slice(0, 6)
}

function toWritingTask(sentence: ListeningSentence): WritingTask {
  const topic = sentence.topic || topicFor(sentence.text)
  return {
    id: sentence.source ? `tatoeba-${sentence.source.sentenceId}` : `fallback-${sentence.text.slice(0, 20)}`,
    chinese: sentence.translation,
    sample: sentence.text,
    alternatives: [],
    keyPhrases: keyPhrasesFor(sentence.text),
    tip: '先找出主句的“谁做什么”，再处理从句、时间方式和修饰成分；不要为了逐字对应而牺牲自然语序。',
    category: topic === 'work' ? '职场表达' : topic === 'life' ? '生活表达' : '综合表达',
    source: sentence.source,
  }
}

export async function getDailyWritingTasks(): Promise<DailyWritingResult> {
  const date = localDateKey()
  const cached = readBank(WRITING_CACHE_KEY, date)
  if (cached) return { date, tasks: selectSessionSentences(cached.sentences, WRITING_SESSION_SIZE).map(toWritingTask), isFallback: false }
  try {
    const sentences = await fetchSentenceBatch(12, false)
    writeBank(WRITING_CACHE_KEY, date, sentences)
    return { date, tasks: sentences.slice(0, WRITING_SESSION_SIZE).map(toWritingTask), isFallback: false }
  } catch {
    return fallbackWriting(date)
  }
}

export async function getMoreWritingTasks(excludeIds: number[]): Promise<DailyWritingResult> {
  const date = localDateKey()
  const cached = readBank(WRITING_CACHE_KEY, date)
  const available = cached?.sentences.filter(item => !excludeIds.includes(item.source!.sentenceId)).slice(0, WRITING_SESSION_SIZE) || []
  if (available.length) return { date, tasks: available.map(toWritingTask), isFallback: false }
  try {
    const fetched = await fetchSentenceBatch(WRITING_SESSION_SIZE + 6, false)
    const sentences = fetched.filter(item => !excludeIds.includes(item.source!.sentenceId)).slice(0, WRITING_SESSION_SIZE)
    if (!sentences.length) throw new Error('No new sentences')
    writeBank(WRITING_CACHE_KEY, date, [...(cached?.sentences || []), ...sentences].slice(-60))
    return { date, tasks: sentences.map(toWritingTask), isFallback: false }
  } catch {
    return fallbackWriting(date)
  }
}
