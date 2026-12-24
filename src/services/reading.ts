import { readingArticle, type ReadingArticle, type ReadingQuestion } from '../data/lessons'
import { fetchJson, localDateKey, prioritizeTopics, safeHttpsUrl, seededShuffle, topicFor } from './daily'

const API_URL = 'https://public-api.wordpress.com/rest/v1.1/sites/longreads.com/posts'
const CACHE_KEY = 'fluento-longreads-reading-bank-v2'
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
    .filter(text => text.length >= 60 && !/\||\b\d[\d,]*\s+words\b|\(\d+\s+minutes?\)/i.test(text))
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

interface PositionedSentence {
  text: string
  paragraph: number
}

function positionedSentences(paragraphs: string[]): PositionedSentence[] {
  const seen = new Set<string>()
  return paragraphs.flatMap((paragraph, paragraphIndex) => sentencesIn([paragraph])
    .filter(text => {
      const words = text.split(/\s+/).length
      const balancedParentheses = (text.match(/\(/g) || []).length === (text.match(/\)/g) || []).length
      if (words < 14 || words > 55 || seen.has(text) || !balancedParentheses || /\b[A-Z]\.$|\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|etc)\.$|[:;]$/.test(text)) return false
      seen.add(text)
      return true
    })
    .map(text => ({ text, paragraph: paragraphIndex })))
}

function distributedSentences(candidates: PositionedSentence[], count: number) {
  return Array.from({ length: count }, (_, index) => candidates[Math.floor(index * (candidates.length - 1) / (count - 1))]!)
}

function contradictedStatement(sentence: PositionedSentence) {
  const text = sentence.text
  if (/["“”‘’]|\b(may|might|could|would|should|must|often|sometimes|usually|generally|probably|perhaps|likely|seem|seems|seemed|appear|appears|appeared|suggest|suggests|suggested|some|many|most|few|all|every|each|any)\b/i.test(text)) return ''
  const negative = /\b(is|are|was|were)\s+not\b/i
  if (negative.test(text)) return text.replace(negative, '$1')
  if (/\b(not|never|no|none|neither|nor|hardly|seldom|rarely|without)\b/i.test(text)) return ''
  const contrasts: [RegExp, string][] = [
    [/\bbefore\b/i, 'after'],
    [/\bafter\b/i, 'before'],
    [/\bmore\b/i, 'less'],
    [/\bless\b/i, 'more'],
    [/\bbetter\b/i, 'worse'],
    [/\bworse\b/i, 'better'],
    [/\bfirst\b/i, 'last'],
    [/\bearlier\b/i, 'later'],
    [/\blater\b/i, 'earlier'],
  ]
  const contrast = contrasts.find(([pattern]) => pattern.test(text))
  if (contrast && !/\bmore or less\b/i.test(text)) return text.replace(contrast[0], contrast[1])
  const number = /\b\d+(?:\.\d+)?\b/
  if (number.test(text)) return text.replace(number, value => String(Number(value) + 1))
  const positive = /\b(is|are|was|were)\b/i
  return positive.test(text) ? text.replace(positive, '$1 not') : ''
}

function supportedClaimQuestion(candidates: PositionedSentence[], excluded: PositionedSentence[], seed: string): ReadingQuestion | null {
  const available = candidates.filter(item => !excluded.includes(item) && !/["“”‘’]/.test(item.text))
  const correct = available[Math.floor(available.length / 3)]
  if (!correct) return null
  const distractors = seededShuffle(available.filter(item => item !== correct), `${seed}-claim-sources`)
    .map(item => contradictedStatement(item))
    .filter(statement => statement && statement !== correct.text)
    .slice(0, 3)
  if (distractors.length !== 3 || new Set(distractors).size !== 3) return null
  const options = seededShuffle([correct.text, ...distractors], `${seed}-claim-options`)
  return {
    kind: 'supported-claim',
    question: 'Which statement is supported by the information in the passage?',
    options,
    answer: options.indexOf(correct.text),
    explanation: `只有正确选项完整保留了原文信息；其余选项改写了时间、数量、比较或肯定与否定关系。第 ${correct.paragraph + 1} 段原文：${correct.text}`,
  }
}

function trueFalseQuestion(source: PositionedSentence, seed: string): ReadingQuestion | null {
  if (/["“”‘’]/.test(source.text)) return null
  const contradiction = contradictedStatement(source)
  const useFalse = Boolean(contradiction) && seededShuffle([false, true], `${seed}-judgement`)[0]
  const statement = useFalse && contradiction ? contradiction : source.text
  return {
    kind: 'true-false-not-given',
    question: `Do the following statements agree with the information given in the passage?\n\n${statement}`,
    options: ['TRUE', 'FALSE', 'NOT GIVEN'],
    answer: useFalse ? 1 : 0,
    explanation: `${useFalse ? '题干改写了原文的关键事实或逻辑关系，因此与原文不符。' : '题干与原文陈述的信息一致。'}第 ${source.paragraph + 1} 段原文：${source.text}`,
  }
}

function matchingQuestion(sentence: PositionedSentence, paragraphCount: number, seed: string): ReadingQuestion {
  const otherParagraphs = seededShuffle(Array.from({ length: paragraphCount }, (_, index) => index).filter(index => index !== sentence.paragraph), `${seed}-paragraphs`).slice(0, 3)
  const correct = `Paragraph ${sentence.paragraph + 1}`
  const options = seededShuffle([correct, ...otherParagraphs.map(index => `Paragraph ${index + 1}`)], `${seed}-matching-options`)
  return {
    kind: 'matching-information',
    question: `Which paragraph contains the following information?\n\n${sentence.text}`,
    options,
    answer: options.indexOf(correct),
    explanation: `该信息位于第 ${sentence.paragraph + 1} 段。需要结合整句含义定位，不能只寻找个别相同词汇。`,
  }
}

function makeQuestions(paragraphs: string[], seed: string): ReadingQuestion[] {
  if (paragraphs.length < 4) return []
  const candidates = positionedSentences(paragraphs)
  if (candidates.length < 4) return []
  const selected = distributedSentences(candidates, 4)
  const firstQuestion = supportedClaimQuestion(candidates, [selected[1], selected[3]], seed)
  if (!firstQuestion) return []
  const judgement = trueFalseQuestion(selected[1], seed)
  if (!judgement) return []
  return [firstQuestion, judgement, matchingQuestion(selected[3], paragraphs.length, seed)]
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
  if (wordCount < 450 || paragraphs.length < 4 || (longWordRatio < 0.15 && averageSentenceLength < 13)) return null

  const title = htmlText(post.title)
  const topic = topicFor(`${title} ${fullText}`)
  const excerpt = htmlText(post.excerpt)
  if (/\b(top\s+\d+|longreads of the week|editors recommend|reading list|week in reads)\b/i.test(`${title} ${excerpt}`)) return null
  const questions = makeQuestions(paragraphs, `${post.ID}-${seed}`)
  if (questions.length !== 3) return null
  return {
    id: `longreads-${post.ID}`,
    category: topic === 'work' ? '职场与社会' : topic === 'life' ? '生活与人物' : '文化与生活',
    level: '雅思难度 · 原版文章',
    title,
    subtitle: excerpt.length <= 220 && excerpt !== paragraphs[0] ? excerpt : '原版文章节选，训练主旨概括、信息定位与逻辑判断。',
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
