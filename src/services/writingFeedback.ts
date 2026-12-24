export interface WritingFeedbackInput {
  sample: string
  keyPhrases: string[]
}

export interface PhraseMatch {
  expected: string
  actual: string
  kind: 'exact' | 'inflection' | 'synonym'
}

export interface WritingIssue {
  message: string
  context: string
  suggestion: string
}

export interface WritingEvaluation {
  overall: number
  content: number
  grammar: number
  spelling: number
  naturalness: number
  matchedPhrases: string[]
  missedPhrases: string[]
  matches: PhraseMatch[]
  grammarIssues: WritingIssue[]
  spellingIssues: WritingIssue[]
  styleIssues: WritingIssue[]
  notice: string
  usedOnlineCheck: boolean
}

interface Token {
  text: string
  lower: string
  lemma: string
  forms: Set<string>
}

interface LanguageToolMatch {
  message: string
  offset: number
  length: number
  replacements?: { value: string }[]
  rule?: {
    issueType?: string
    category?: { id?: string }
  }
}

const IRREGULAR_LEMMAS: Record<string, string> = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  has: 'have', had: 'have', having: 'have',
  does: 'do', did: 'do', done: 'do', doing: 'do',
  goes: 'go', went: 'go', gone: 'go',
  comes: 'come', came: 'come', coming: 'come',
  gets: 'get', got: 'get', gotten: 'get', getting: 'get',
  makes: 'make', made: 'make', making: 'make',
  takes: 'take', took: 'take', taken: 'take', taking: 'take',
  gives: 'give', gave: 'give', given: 'give', giving: 'give',
  knows: 'know', knew: 'know', known: 'know',
  thinks: 'think', thought: 'think',
  feels: 'feel', felt: 'feel',
  finds: 'find', found: 'find',
  leaves: 'leave', left: 'leave',
  brings: 'bring', brought: 'bring',
  buys: 'buy', bought: 'buy', buying: 'buy',
  says: 'say', said: 'say', saying: 'say',
  sees: 'see', saw: 'see', seen: 'see',
  speaks: 'speak', spoke: 'speak', spoken: 'speak',
  writes: 'write', wrote: 'write', written: 'write',
  reads: 'read', read: 'read',
  runs: 'run', ran: 'run',
  eats: 'eat', ate: 'eat', eaten: 'eat', eating: 'eat',
  begins: 'begin', began: 'begin', begun: 'begin',
  becomes: 'become', became: 'become',
  chooses: 'choose', chose: 'choose', chosen: 'choose',
  teaches: 'teach', taught: 'teach',
  learns: 'learn', learnt: 'learn', learned: 'learn',
  pays: 'pay', paid: 'pay', paying: 'pay',
  tries: 'try', tried: 'try', trying: 'try',
  cries: 'cry', cried: 'cry', crying: 'cry',
  dies: 'die', died: 'die', dying: 'die',
  lies: 'lie', lied: 'lie', lying: 'lie',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad',
  children: 'child', people: 'person', men: 'man', women: 'woman',
  feet: 'foot', teeth: 'tooth', mice: 'mouse',
}

const SYNONYM_GROUPS = [
  ['begin', 'start', 'commence'],
  ['big', 'large'],
  ['buy', 'purchase'],
  ['choose', 'select'],
  ['clever', 'smart', 'intelligent'],
  ['difficult', 'hard'],
  ['easy', 'simple'],
  ['enough', 'sufficient'],
  ['fast', 'quick', 'rapid'],
  ['finish', 'complete'],
  ['happy', 'glad', 'pleased'],
  ['help', 'assist'],
  ['important', 'significant'],
  ['little', 'small'],
  ['many', 'numerous'],
  ['often', 'frequently'],
  ['quiet', 'silent'],
  ['remember', 'recall'],
  ['show', 'demonstrate', 'illustrate'],
  ['speak', 'talk'],
  ['use', 'utilise', 'utilize'],
  ['wrong', 'incorrect'],
]

const LOCAL_SPELLINGS: Record<string, string> = {
  accomodate: 'accommodate', adress: 'address', arguement: 'argument',
  becuase: 'because', begining: 'beginning', definately: 'definitely',
  enviroment: 'environment', freind: 'friend', goverment: 'government',
  grammer: 'grammar', independant: 'independent', neccessary: 'necessary',
  occured: 'occurred', recieve: 'receive', seperate: 'separate',
  studing: 'studying', teh: 'the', tomorow: 'tomorrow', untill: 'until',
  wich: 'which', writting: 'writing',
}

const synonymCache = new Map<string, string[]>()

function lemma(word: string) {
  const lower = word.toLowerCase()
  if (IRREGULAR_LEMMAS[lower]) return IRREGULAR_LEMMAS[lower]
  if (lower.length > 5 && /iest$/.test(lower)) return `${lower.slice(0, -4)}y`
  if (lower.length > 4 && /ier$/.test(lower)) return `${lower.slice(0, -3)}y`
  if (lower.length > 5 && /ing$/.test(lower)) {
    let base = lower.slice(0, -3)
    if (/([bdgmnprt])\1$/.test(base)) base = base.slice(0, -1)
    else if (base.endsWith('i')) return `${base.slice(0, -1)}y`
    else if (base.length <= 3 || /(at|bl|iz)$/.test(base)) base += 'e'
    return base
  }
  if (lower.length > 4 && /ed$/.test(lower)) {
    let base = lower.slice(0, -2)
    if (/([bdgmnprt])\1$/.test(base)) base = base.slice(0, -1)
    else if (base.endsWith('i')) return `${base.slice(0, -1)}y`
    else if (base.length <= 3 || /(at|bl|iz)$/.test(base)) base += 'e'
    return base
  }
  if (lower.length > 4 && /ies$/.test(lower)) return `${lower.slice(0, -3)}y`
  if (lower.length > 4 && /(ches|shes|sses|xes|zes|oes)$/.test(lower)) return lower.slice(0, -2)
  if (lower.length > 3 && /s$/.test(lower) && !/ss$/.test(lower)) return lower.slice(0, -1)
  return lower
}

function wordForms(word: string) {
  const lower = word.toLowerCase()
  const forms = new Set([lemma(lower)])
  if (/(ing|ed)$/.test(lower) && !IRREGULAR_LEMMAS[lower]) {
    const suffixLength = lower.endsWith('ing') ? 3 : 2
    const base = lower.slice(0, -suffixLength)
    const doubled = /([bdgmnprt])\1$/.test(base)
    const stem = doubled ? base.slice(0, -1) : base
    forms.add(stem)
    if (!doubled) forms.add(`${stem}e`)
  }
  return forms
}

function sameWord(first: string, second: string) {
  const secondForms = wordForms(second)
  return [...wordForms(first)].some(form => secondForms.has(form))
}

function tokens(text: string): Token[] {
  return (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) || []).map(value => {
    const lower = value.toLowerCase().replace(/’/g, "'")
    return { text: value, lower, lemma: lemma(lower), forms: wordForms(lower) }
  })
}

function localSynonyms(word: string) {
  const group = SYNONYM_GROUPS.find(words => words.some(item => sameWord(item, word)))
  return group?.filter(item => !sameWord(item, word)) || []
}

async function onlineSynonyms(word: string): Promise<{ words: string[]; online: boolean }> {
  const local = localSynonyms(word)
  const cached = synonymCache.get(word)
  if (cached) return { words: [...new Set([...local, ...cached])], online: true }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 7000)
  try {
    const response = await fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&max=12`, { signal: controller.signal })
    if (!response.ok) throw new Error('Synonym request failed')
    const payload = await response.json() as { word?: string }[]
    const words = payload.map(item => item.word || '').filter(item => /^[A-Za-z-]+$/.test(item))
    synonymCache.set(word, words)
    return { words: [...new Set([...local, ...words])], online: true }
  } catch {
    return { words: local, online: false }
  } finally {
    window.clearTimeout(timer)
  }
}

function localLanguageIssues(text: string) {
  const grammarIssues: WritingIssue[] = []
  const spellingIssues: WritingIssue[] = []
  const styleIssues: WritingIssue[] = []
  const grammarRules = [
    { pattern: /\b(he|she|it)\s+don't\b/i, message: '第三人称单数主语通常搭配 doesn’t，而不是 don’t。', suggestion: "doesn't" },
    { pattern: /\b(i|you|we|they)\s+doesn't\b/i, message: '这里的主语通常搭配 don’t，而不是 doesn’t。', suggestion: "don't" },
    { pattern: /\b(did|didn't|did not)\s+([a-z]+ed)\b/i, message: 'did 后面的动词通常使用原形。', suggestion: '将过去式改为动词原形' },
    { pattern: /\b(more\s+better|more\s+easier|most\s+best)\b/i, message: '这里存在重复比较级或最高级。', suggestion: '保留一个比较级或最高级形式' },
    { pattern: /\b(is|are|was|were)\s+(is|are|was|were)\b/i, message: '这里连续使用了两个 be 动词，请检查句子结构。', suggestion: '删除多余的 be 动词' },
  ]
  grammarRules.forEach(rule => {
    const match = text.match(rule.pattern)
    if (match) grammarIssues.push({ message: rule.message, context: match[0], suggestion: rule.suggestion })
  })
  ;(text.toLowerCase().match(/[a-z]+/g) || []).forEach(word => {
    const suggestion = LOCAL_SPELLINGS[word]
    if (suggestion) spellingIssues.push({ message: `“${word}”可能是拼写错误。`, context: word, suggestion })
  })
  const repeated = text.match(/\b([a-z]+)\s+\1\b/i)
  if (repeated) styleIssues.push({ message: '相邻单词重复，表达可能不自然。', context: repeated[0], suggestion: repeated[1] })
  if (/^[a-z]/.test(text.trim())) styleIssues.push({ message: '英文句首通常需要大写。', context: text.trim().slice(0, 16), suggestion: '大写首字母' })
  if (!/[.!?]["'’)]?$/.test(text.trim())) styleIssues.push({ message: '完整句子末尾通常需要标点。', context: text.trim().slice(-20), suggestion: '补充句号、问号或感叹号' })
  return { grammarIssues, spellingIssues, styleIssues }
}

async function languageToolIssues(text: string) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ text, language: 'en-US' }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('Language check failed')
    const payload = await response.json() as { matches?: LanguageToolMatch[] }
    const issues = (payload.matches || []).map(match => ({
      issue: {
        message: match.message,
        context: text.slice(match.offset, match.offset + match.length),
        suggestion: match.replacements?.[0]?.value || '',
      },
      category: match.rule?.category?.id || '',
      issueType: match.rule?.issueType || '',
    }))
    return {
      online: true,
      grammarIssues: issues.filter(item => item.issueType === 'grammar' || ['GRAMMAR', 'PUNCTUATION', 'CASING'].includes(item.category)).map(item => item.issue).slice(0, 4),
      spellingIssues: issues.filter(item => item.issueType === 'misspelling' || item.category === 'TYPOS').map(item => item.issue).slice(0, 4),
      styleIssues: issues.filter(item => !['misspelling', 'grammar'].includes(item.issueType) && !['GRAMMAR', 'PUNCTUATION', 'CASING', 'TYPOS'].includes(item.category)).map(item => item.issue).slice(0, 4),
    }
  } catch {
    return { online: false, ...localLanguageIssues(text) }
  } finally {
    window.clearTimeout(timer)
  }
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

export async function evaluateWriting(draft: string, input: WritingFeedbackInput): Promise<WritingEvaluation> {
  const actualTokens = tokens(draft)
  const expectedPhrases = [...new Set(input.keyPhrases.filter(Boolean))]
  const preliminaryMissed = expectedPhrases.filter(phrase => {
    const expectedTokens = tokens(phrase)
    return !expectedTokens.length || !actualTokens.some(token => token.lemma === expectedTokens[0].lemma)
  })
  const singleWords = [...new Set(preliminaryMissed.map(phrase => tokens(phrase)).filter(parts => parts.length === 1).map(parts => parts[0].lower))]
  const [language, synonyms] = await Promise.all([
    languageToolIssues(draft),
    Promise.all(singleWords.map(async word => ({ word, ...(await onlineSynonyms(word)) }))),
  ])
  const synonymMap = new Map(synonyms.map(item => [item.word, item.words]))
  const usedIndexes = new Set<number>()
  const matches: PhraseMatch[] = []

  expectedPhrases.forEach(phrase => {
    const expectedTokens = tokens(phrase)
    if (!expectedTokens.length) return
    const findMatch = (mode: 'exact' | 'inflection') => {
      for (let start = 0; start <= actualTokens.length - expectedTokens.length; start += 1) {
        const indexes = expectedTokens.map((_, offset) => start + offset)
        if (indexes.some(index => usedIndexes.has(index))) continue
        const matched = expectedTokens.every((expected, offset) => {
          const actual = actualTokens[start + offset]
          return mode === 'exact' ? actual.lower === expected.lower : [...actual.forms].some(form => expected.forms.has(form))
        })
        if (matched) return { indexes, kind: mode }
      }
      return null
    }
    let match: { indexes: number[]; kind: PhraseMatch['kind'] } | null = findMatch('exact') || findMatch('inflection')
    let actual = ''
    if (match) actual = actualTokens.slice(match.indexes[0], match.indexes[match.indexes.length - 1] + 1).map(token => token.text).join(' ')
    if (!match && expectedTokens.length === 1) {
      const expected = expectedTokens[0]
      const alternatives = synonymMap.get(expected.lower) || localSynonyms(expected.lower)
      const index = actualTokens.findIndex((token, tokenIndex) => !usedIndexes.has(tokenIndex) && token.lemma !== expected.lemma && alternatives.some(alternative => sameWord(alternative, token.lower)))
      if (index >= 0) {
        match = { indexes: [index], kind: 'synonym' }
        actual = actualTokens[index].text
      }
    }
    if (match) {
      match.indexes.forEach(index => usedIndexes.add(index))
      matches.push({ expected: phrase, actual, kind: match.kind })
    }
  })

  const matchedPhrases = matches.map(match => match.expected)
  const missedPhrases = expectedPhrases.filter(phrase => !matchedPhrases.includes(phrase))
  const content = expectedPhrases.length ? clampScore(matchedPhrases.length / expectedPhrases.length * 100) : 0
  const grammar = clampScore(100 - language.grammarIssues.length * 18)
  const spelling = clampScore(100 - language.spellingIssues.length * 20)
  const naturalness = clampScore(100 - language.styleIssues.length * 12)
  const synonymUnavailable = synonyms.some(item => !item.online)
  const notices = [
    language.online ? '' : '在线语法检查暂不可用，本次仅使用本地基础规则，无法覆盖全部语法与拼写问题。',
    synonymUnavailable ? '在线同义词库暂不可用，已使用内置同义词与词形规则。' : '',
  ].filter(Boolean)
  return {
    overall: clampScore(content * 0.5 + grammar * 0.2 + spelling * 0.15 + naturalness * 0.15),
    content,
    grammar,
    spelling,
    naturalness,
    matchedPhrases,
    missedPhrases,
    matches,
    grammarIssues: language.grammarIssues,
    spellingIssues: language.spellingIssues,
    styleIssues: language.styleIssues,
    notice: notices.join(' ') || '同义表达与词形变化可计入内容分；语言检查结果仅供学习参考。',
    usedOnlineCheck: language.online,
  }
}
