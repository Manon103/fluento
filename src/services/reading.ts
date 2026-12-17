import { readingArticle, type ReadingArticle, type ReadingQuestion } from '../data/lessons'
import { fetchJson, localDateKey, prioritizeTopics, safeHttpsUrl, seededShuffle, topicFor } from './daily'

const API_URL = 'https://public-api.wordpress.com/rest/v1.1/sites/longreads.com/posts'
const CACHE_KEY = 'fluento-longreads-reading-bank-v1'
const BANK_SIZE = 6

interface WordPressPost {
  ID: number
  title: string
  content: string
  excerpt: string
  URL: string
  date: string
}

interface ReadingBank {
  date: string
  articles: ReadingArticle[]
}

export interface DailyReadingResult {
  date: string
  article: ReadingArticle
  isFallback: boolean
  message?: string
}

const QUESTION_STOP_WORDS = new Set(['between', 'because', 'through', 'against', 'before', 'after', 'during', 'about', 'there', 'their', 'where', 'which', 'would', 'could', 'should', 'people', 'something', 'anything', 'nothing', 'always', 'really', 'little', 'every', 'never', 'another', 'around', 'still', 'those', 'these', 'while', 'under', 'being', 'having'])

function htmlText(html: string) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  doc.querySelectorAll('script, style, iframe, form, figure').forEach(element => element.remove())
  return doc.body.textContent?.replace(/\s+/g, ' ').trim() || ''
}

function articleParagraphs(html: string) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  doc.querySelectorAll('script, style, iframe, form, figure').forEach(element => element.remove())
  const candidates = [...doc.querySelectorAll('p')]
    .map(element => element.textContent?.replace(/\s+/g, ' ').trim() || '')
    .filter(text => text.length >= 60)
  const paragraphs: string[] = []
  let wordCount = 0
  for (const paragraph of candidates) {
    if (paragraphs.length >= 6 || (paragraphs.length >= 4 && wordCount >= 650)) break
    paragraphs.push(paragraph)
    wordCount += paragraph.split(/\s+/).length
  }
  return paragraphs
}

function sentencesIn(paragraphs: string[]) {
  return paragraphs.flatMap(paragraph => paragraph.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).map(sentence => sentence.trim())
}

function contentWords(text: string) {
  return (text.match(/[A-Za-z][A-Za-z'-]*/g) || []).filter(word => word.length >= 7 && !QUESTION_STOP_WORDS.has(word.toLowerCase()))
}

function makeQuestions(paragraphs: string[], seed: string): ReadingQuestion[] {
  const candidates = sentencesIn(paragraphs).filter(sentence => {
    const words = sentence.split(/\s+/)
    return words.length >= 16 && words.length <= 55 && contentWords(sentence).length > 0
  })
  if (candidates.length < 3) return []
  const distractorPool = [...new Set(contentWords(paragraphs.join(' ')).map(word => word.toLowerCase()))]
  const selected = [0, 1, 2].map(index => candidates[Math.floor(index * (candidates.length - 1) / 2)])

  return selected.map((sentence, index) => {
    const targets = contentWords(sentence)
    const target = targets[Math.floor(targets.length / 2)]
    const distractors = seededShuffle(distractorPool.filter(word => word !== target.toLowerCase()), `${seed}-distractors-${index}`).slice(0, 3)
    const options = seededShuffle([target.toLowerCase(), ...distractors], `${seed}-options-${index}`)
    return {
      question: `According to the article, which word completes this sentence? “${sentence.replace(target, '_____')}”`,
      options,
      answer: options.indexOf(target.toLowerCase()),
      explanation: `原文依据：${sentence}`,
    }
  }).filter(question => question.options.length === 4 && question.answer >= 0)
}

function mapArticle(post: WordPressPost, seed: string): ReadingArticle | null {
  const url = safeHttpsUrl(post.URL, 'longreads.com')
  if (!post.ID || !url || typeof post.content !== 'string') return null
  const paragraphs = articleParagraphs(post.content)
  const fullText = paragraphs.join(' ')
  const wordCount = fullText ? fullText.split(/\s+/).length : 0
  const sentences = sentencesIn(paragraphs)
  const words = fullText.match(/[A-Za-z][A-Za-z'-]*/g) || []
  const longWordRatio = words.length ? words.filter(word => word.length >= 7).length / words.length : 0
  const averageSentenceLength = sentences.length ? words.length / sentences.length : 0
  if (wordCount < 240 || paragraphs.length < 2 || (longWordRatio < 0.15 && averageSentenceLength < 13)) return null

  const questions = makeQuestions(paragraphs, `${post.ID}-${seed}`)
  if (questions.length !== 3) return null
  const title = htmlText(post.title)
  const topic = topicFor(`${title} ${fullText}`)
  const excerpt = htmlText(post.excerpt)
  return {
    id: `longreads-${post.ID}`,
    category: topic === 'work' ? '职场与社会' : topic === 'life' ? '生活与人物' : '文化与生活',
    level: '六级+ · 原版文章',
    title,
    subtitle: excerpt.length <= 220 && excerpt !== paragraphs[0] ? excerpt : '原版文章节选，训练细节定位、复杂句理解与语境词义。',
    paragraphs,
    questions,
    wordCount,
    topic,
    source: {
      provider: 'Longreads',
      articleId: post.ID,
      url,
      publishedAt: post.date,
    },
  }
}

function readBank(date = localDateKey()) {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') as ReadingBank | null
    if (!cached || cached.date !== date || !Array.isArray(cached.articles) || !cached.articles.length) return null
    const valid = cached.articles.every(article => article && typeof article.title === 'string' && Array.isArray(article.paragraphs) && article.questions?.length === 3 && safeHttpsUrl(article.source?.url, 'longreads.com'))
    return valid ? cached : null
  } catch {
    return null
  }
}

function writeBank(date: string, articles: ReadingArticle[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ date, articles }))
  } catch {
    return
  }
}

async function fetchReadingBank(seed: string, page = 1) {
  const params = new URLSearchParams({
    number: '40',
    page: String(page),
    fields: 'ID,title,content,excerpt,URL,date',
  })
  const payload = await fetchJson(`${API_URL}?${params}`, 20000)
  const posts = Array.isArray(payload?.posts) ? payload.posts : []
  const articles = posts.map((post: WordPressPost) => mapArticle(post, seed)).filter((article: ReadingArticle | null): article is ReadingArticle => article !== null)
  const selected = prioritizeTopics(articles, article => `${article.title} ${article.paragraphs.join(' ')}`, seed).slice(0, BANK_SIZE)
  if (!selected.length) throw new Error('No suitable articles')
  return selected
}

function fallback(date: string): DailyReadingResult {
  return {
    date,
    article: readingArticle,
    isFallback: true,
    message: 'Longreads 暂时无法连接，先使用内置阅读文章；下次进入会自动重试。',
  }
}

export async function getDailyReadingArticle(): Promise<DailyReadingResult> {
  const date = localDateKey()
  const cached = readBank(date)
  if (cached) return { date, article: cached.articles[0], isFallback: false }
  try {
    const articles = await fetchReadingBank(date)
    writeBank(date, articles)
    return { date, article: articles[0], isFallback: false }
  } catch {
    return fallback(date)
  }
}

export async function getMoreReadingArticle(excludeIds: string[]): Promise<DailyReadingResult> {
  const date = localDateKey()
  const cached = readBank(date)
  const available = cached?.articles.find(article => !excludeIds.includes(article.id))
  if (available) return { date, article: available, isFallback: false }
  try {
    const older = await fetchReadingBank(`${date}-older`, 2)
    const article = older.find(item => !excludeIds.includes(item.id))
    if (!article) throw new Error('No unread articles')
    const merged = [...(cached?.articles || []), ...older.filter(item => !cached?.articles.some(cachedItem => cachedItem.id === item.id))].slice(0, 12)
    writeBank(date, merged)
    return { date, article, isFallback: false }
  } catch {
    if (cached?.articles.length) {
      return {
        date,
        article: seededShuffle(cached.articles, `${date}-repeat-${excludeIds.length}`)[0],
        isFallback: false,
        message: '今日文章已全部读完，为你重新推荐一篇；可继续巩固或明天再来。',
      }
    }
    return fallback(date)
  }
}
