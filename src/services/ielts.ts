import { ieltsQuestions as fallbackQuestions, type IeltsQuestion } from '../data/ielts'
import type { ListeningSentence, ReadingArticle, WritingTask } from '../data/lessons'
import { localDateKey, seededShuffle } from './daily'
import { getDailyReadingArticle } from './reading'
import { getDailyListeningSentences, getDailyWritingTasks } from './tatoeba'

export interface DailyIeltsResult {
  date: string
  questions: IeltsQuestion[]
  isFallback: boolean
  message?: string
}

function sentenceSource(sentence: ListeningSentence) {
  return sentence.source ? {
    label: `Tatoeba 原句 #${sentence.source.sentenceId}`,
    url: sentence.source.sentenceUrl,
  } : undefined
}

function listeningQuestions(sentences: ListeningSentence[], date: string): IeltsQuestion[] {
  const selected = seededShuffle(sentences, `${date}-ielts-listening`).slice(0, 2)
  return selected.map((sentence, index) => {
    const distractors = seededShuffle(sentences.filter(item => item.text !== sentence.text), `${date}-ielts-listening-options-${index}`)
    const distractorTranslations = [...new Set(distractors.map(item => item.translation))].filter(translation => translation !== sentence.translation).slice(0, 3)
    const options = seededShuffle([sentence.translation, ...distractorTranslations], `${date}-ielts-listening-answer-${index}`)
    return {
      id: `daily-listening-${sentence.source?.sentenceId || index}`,
      module: 'listening',
      eyebrow: '听力 · 主旨理解',
      prompt: '录音主要表达了什么？选择最符合原意的一项。',
      audioText: sentence.text,
      audioUrl: sentence.audioUrl,
      options,
      answer: options.indexOf(sentence.translation),
      explanation: `原句：${sentence.text} 参考中文：${sentence.translation}`,
      source: sentenceSource(sentence),
    }
  })
}

function readingQuestions(article: ReadingArticle): IeltsQuestion[] {
  const kindLabels = {
    'main-idea': '全文主旨',
    'true-false-not-given': 'TRUE / FALSE / NOT GIVEN',
    'matching-information': '段落信息定位',
    'supported-claim': '细节与逻辑判断',
    inference: '推理判断',
  }
  return article.questions.map((question, index) => ({
    id: `daily-reading-${article.id}-${index}`,
    module: 'reading',
    eyebrow: `阅读 · ${kindLabels[question.kind]}`,
    prompt: question.question,
    passage: article.paragraphs.join('\n\n'),
    options: question.options,
    answer: question.answer,
    explanation: question.explanation,
    source: article.source ? { label: `Longreads · ${article.title}`, url: article.source.url } : undefined,
  }))
}

function writingQuestions(tasks: WritingTask[], date: string): IeltsQuestion[] {
  return seededShuffle(tasks, `${date}-ielts-writing`).slice(0, 2).map((task, index) => ({
    id: `daily-writing-${task.id || index}`,
    module: 'writing',
    eyebrow: '写作 · 中译英表达',
    prompt: task.chinese,
    mode: 'translation',
    options: [],
    answer: -1,
    keyPhrases: task.keyPhrases,
    sampleAnswer: task.sample,
    explanation: task.tip,
    source: task.source ? {
      label: `Tatoeba 原句 #${task.source.sentenceId}`,
      url: task.source.sentenceUrl,
    } : undefined,
  }))
}

function fallback(date: string, unavailable: string[]): DailyIeltsResult {
  return {
    date,
    questions: fallbackQuestions,
    isFallback: true,
    message: `${unavailable.join('、')}暂时无法连接，本次使用内置原创题；下次进入会自动重试。`,
  }
}

export async function getDailyIeltsQuestions(): Promise<DailyIeltsResult> {
  const date = localDateKey()
  try {
    const [listening, reading, writing] = await Promise.all([
      getDailyListeningSentences(),
      getDailyReadingArticle(),
      getDailyWritingTasks(),
    ])
    const unavailable = [
      listening.isFallback ? 'Tatoeba 听力' : '',
      reading.isFallback ? 'Longreads 阅读' : '',
      writing.isFallback ? 'Tatoeba 写作' : '',
    ].filter(Boolean)
    if (unavailable.length === 3) return fallback(date, unavailable)
    const questions = [
      ...listeningQuestions(listening.sentences, date),
      ...readingQuestions(reading.article),
      ...writingQuestions(writing.tasks, date),
    ]
    const valid = questions.every(question => question.mode === 'translation'
      ? Boolean(question.sampleAnswer && question.keyPhrases?.length)
      : (question.options.length === 3 || question.options.length === 4) && new Set(question.options).size === question.options.length && question.answer >= 0 && question.answer < question.options.length)
    if (questions.length !== 7 || !valid) throw new Error('Incomplete daily IELTS questions')
    return {
      date,
      questions,
      isFallback: unavailable.length > 0,
      message: unavailable.length ? `${unavailable.join('、')}暂时无法连接，对应模块使用内置语料；其余模块已按今日内容更新。` : undefined,
    }
  } catch {
    return fallback(date, ['Tatoeba', 'Longreads'])
  }
}
