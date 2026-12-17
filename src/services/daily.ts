export type Topic = 'life' | 'work' | 'general'

const LIFE_PATTERN = /family|home|friend|relationship|health|food|cook|meal|dinner|breakfast|lunch|travel|love|parent|father|mother|children|child|kids|school|learn|habit|morning|evening|weekend|garden|music|movie|book|read|hobby|sleep|community|emotion|memory|daydream|house|room|city|dog|cat|pet|weather|rain|birthday|holiday|phone|coffee|tea|shop|clothes|wear|bus|train|bicycle|park|swim|walk|picture|photo|cold|throat|life|daily/i
const WORK_PATTERN = /work|job|office|meeting|manager|company|business|colleague|client|project|salary|career|employee|labor|workplace|professional|startup/i

export function localDateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function safeHttpsUrl(value: unknown, host?: string) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || (host && url.hostname !== host)) return ''
    return url.toString()
  } catch {
    return ''
  }
}

export function topicFor(text: string): Topic {
  if (LIFE_PATTERN.test(text)) return 'life'
  if (WORK_PATTERN.test(text)) return 'work'
  return 'general'
}

function seedFrom(value: string) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function seededShuffle<T>(items: T[], seedValue: string) {
  let seed = seedFrom(seedValue)
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const shuffled = [...items]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1))
    ;[shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]]
  }
  return shuffled
}

export function prioritizeTopics<T>(items: T[], text: (item: T) => string, seed: string) {
  const shuffled = seededShuffle(items, seed)
  return (['life', 'general', 'work'] as Topic[]).flatMap(topic => shuffled.filter(item => topicFor(text(item)) === topic))
}

export function isAdvancedSentence(text: string, minimumWords: number) {
  const words = text.trim().split(/\s+/)
  const longWords = words.filter(word => word.replace(/[^a-z]/gi, '').length >= 7).length
  const hasClause = /[,;:]|\b(that|which|because|although|unless|whether|while|whose|where)\b/i.test(text)
  return words.length >= minimumWords && (longWords >= 2 || hasClause)
}

export async function fetchJson(url: string, timeout = 15000) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Request failed: ${response.status}`)
    return await response.json()
  } finally {
    window.clearTimeout(timer)
  }
}
