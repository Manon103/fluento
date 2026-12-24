export type Skill = 'listening' | 'reading' | 'writing' | 'ielts'

export interface ListeningSource {
  provider: 'Tatoeba'
  sentenceId: number
  sentenceUrl: string
  sentenceOwner: string | null
  sentenceLicense: string | null
  translationId: number
  translationOwner: string | null
  audioId?: number
  audioAuthor?: string | null
  audioLicense?: string | null
  audioAttributionUrl?: string
}

export interface ListeningSentence {
  text: string
  translation: string
  note?: string
  audioUrl?: string
  topic?: 'life' | 'work' | 'general'
  source?: ListeningSource
}

export const listeningSentences: ListeningSentence[] = [
  {
    text: 'The key to learning a language is consistency, because small efforts repeated every day gradually become lasting habits.',
    translation: '学习一门语言的关键在于坚持，因为每天重复的微小努力会逐渐变成持久的习惯。',
    note: 'because 引导原因状语从句；repeated every day 是过去分词短语，修饰 efforts。',
    topic: 'life',
  },
  {
    text: 'Even when my schedule is packed, I try to listen to an English podcast on my way to work.',
    translation: '即使日程排得很满，我也会尽量在上班路上听英语播客。',
    note: 'even when 表示“即使在……时候”；packed 在这里表示“排满的”。',
    topic: 'work',
  },
  {
    text: 'Could you speak a little more slowly so that I can follow the details of your story?',
    translation: '你能说得再慢一点，好让我跟上你故事里的细节吗？',
    note: 'so that 引导目的状语从句；follow 在这里表示“跟上、听懂”。',
    topic: 'life',
  },
  {
    text: 'Reading aloud in the morning helps me feel more confident when I need to express my ideas at work.',
    translation: '早晨大声朗读让我在工作中需要表达想法时更加自信。',
    note: 'reading aloud 是动名词短语作主语；when 引导时间状语从句。',
    topic: 'work',
  },
  {
    text: 'Instead of waiting for the perfect moment, I have made English practice a natural part of my evening routine.',
    translation: '我不再等待完美时机，而是把英语练习变成了晚间日常中自然的一部分。',
    note: 'instead of 后接动名词；make + 宾语 + 补语表示“使……成为”。',
    topic: 'life',
  },
  {
    text: 'Although making mistakes can be uncomfortable, it often shows us exactly what we need to review next.',
    translation: '尽管犯错会让人不舒服，但它常常准确告诉我们接下来需要复习什么。',
    note: 'although 引导让步状语从句；what 引导宾语从句。',
    topic: 'life',
  },
]

export interface VocabularyItem {
  word: string
  phonetic: string
  meaning: string
  example: string
}

export const vocabulary: Record<string, VocabularyItem> = {
  consistency: {
    word: 'consistency',
    phonetic: '/kənˈsɪstənsi/',
    meaning: 'n. 持续性；一贯性',
    example: 'Consistency matters more than intensity when building a habit.',
  },
  remarkable: {
    word: 'remarkable',
    phonetic: '/rɪˈmɑːrkəbəl/',
    meaning: 'adj. 非凡的；显著的',
    example: 'She has made remarkable progress this year.',
  },
  confident: {
    word: 'confident',
    phonetic: '/kɑːnfɪdənt/',
    meaning: 'adj. 自信的；有把握的',
    example: 'Practice will help you become a more confident speaker.',
  },
}

export type ReadingQuestionKind = 'main-idea' | 'true-false-not-given' | 'matching-information' | 'supported-claim' | 'inference'

export interface ReadingQuestion {
  kind: ReadingQuestionKind
  question: string
  options: string[]
  answer: number
  explanation: string
}

export interface ReadingSource {
  provider: 'Longreads'
  articleId: number
  url: string
  publishedAt: string
}

export interface ReadingArticle {
  id: string
  category: string
  level: string
  title: string
  subtitle: string
  paragraphs: string[]
  questions: ReadingQuestion[]
  wordCount: number
  topic: 'life' | 'work' | 'general'
  source?: ReadingSource
}

export const readingArticle: ReadingArticle = {
  id: 'fallback-reading',
  category: '习惯与成长',
  level: '雅思难度 · 原版语境',
  title: 'The Power of a Ten-Minute Habit',
  subtitle: '通过主旨概括、逻辑判断与推断理解微小习惯的长期价值。',
  wordCount: 328,
  topic: 'life',
  paragraphs: [
    'Many people assume that learning English requires long hours of uninterrupted study, so they postpone practice until an ideal afternoon appears. Because such afternoons are rare in a life filled with family responsibilities, commuting, and unexpected errands, the intention to learn often survives while the habit itself never begins. A more practical approach is to design a routine that fits the life you already have, rather than waiting for a schedule that exists only in your imagination.',
    'A ten-minute habit works not because ten minutes is magical, but because it lowers the psychological barrier to getting started. Instead of demanding that you master an entire chapter, which can feel intimidating after an exhausting day, you might read one short article or listen to a single conversation. Although the immediate gain seems modest, this manageable action reduces resistance and makes returning tomorrow considerably easier. Over months, these brief sessions create consistency, which is far more valuable than occasional bursts of effort followed by weeks of avoidance.',
    'The deeper change occurs when the habit becomes part of your identity. You are no longer someone who is perpetually trying to find time to learn; you are a person who learns English every day, even when circumstances are inconvenient. That identity influences choices that once required deliberate willpower: you begin to notice unfamiliar words in a film, follow more of a conversation without translating every sentence, and feel confident enough to express your own ideas before they sound perfect.',
    'Of course, a rigid target can become another excuse for failure if missing one day makes the whole plan feel pointless. The important thing is to choose an amount of time that remains achievable even on your busiest days, while allowing yourself to continue longer when curiosity carries you forward. Start small, stay attentive to what you understand, and let progress accumulate naturally. Remarkable results often begin with a commitment that seems almost too easy, precisely because it is easy enough to repeat.',
  ],
  questions: [
    {
      kind: 'main-idea',
      question: 'Which option best summarises the writer’s overall argument?',
      options: [
        'Long study sessions are the only effective way to learn.',
        'Small, consistent habits can lead to meaningful progress.',
        'Ten minutes is the perfect study length for everyone.',
        'Learning English requires natural talent.',
      ],
      answer: 1,
      explanation: '文章反复强调“小而持续的行动”比偶尔的高强度学习更有价值；其他选项把局部细节绝对化，或引入了原文没有的观点。',
    },
    {
      kind: 'true-false-not-given',
      question: 'Do the following statements agree with the claims of the writer?\n\nThe writer believes that a ten-minute habit guarantees immediate improvement.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      answer: 1,
      explanation: '第二段明确指出 immediate gain seems modest，并强调长期积累，因此“保证立即进步”与作者观点相反，而不是原文未提及。',
    },
    {
      kind: 'inference',
      question: 'What can be inferred from the final two paragraphs about an effective learning routine?',
      options: [
        'It should remain unchanged even when it no longer suits the learner.',
        'It should be flexible enough to continue through imperfect or busy days.',
        'It becomes effective only when learners stop making conscious choices.',
        'It should focus on achieving perfection before expressing personal ideas.',
      ],
      answer: 1,
      explanation: '第三、四段把学习习惯与身份认同、忙碌时仍可完成的目标联系起来，可推断有效计划需要持续且具有弹性，而非僵化或追求完美。',
    },
  ],
}

export interface WritingTask {
  id: string
  chinese: string
  sample: string
  alternatives: string[]
  keyPhrases: string[]
  tip: string
  category?: string
  source?: ListeningSource
}

export const writingTasks: WritingTask[] = [
  {
    id: 'fallback-writing-0',
    chinese: '即使早晨时间紧张，我也会至少花十分钟复习前一天学到的单词。',
    sample: 'Even on mornings when I am short of time, I spend at least ten minutes reviewing the words I learned the day before.',
    alternatives: [],
    keyPhrases: ['mornings', 'short', 'spend', 'minutes', 'reviewing', 'words', 'learned'],
    tip: '“即使时间紧张”可处理成 when 引导的定语或时间关系；“花时间做某事”用 spend + 时间 + doing sth.。',
    category: '生活表达',
  },
  {
    id: 'fallback-writing-1',
    chinese: '尽管工作让我很忙，我仍尽量每天练习说英语，以便更自然地表达自己。',
    sample: 'Although my work keeps me busy, I try to practice speaking English every day so that I can express myself more naturally.',
    alternatives: [],
    keyPhrases: ['although', 'work', 'keeps', 'busy', 'practice', 'speaking', 'express', 'naturally'],
    tip: 'although 引导让步状语从句，so that 引出目的；“练习做某事”是 practice doing sth.。',
    category: '职场表达',
  },
  {
    id: 'fallback-writing-2',
    chinese: '对我来说，犯错并不可怕，因为它常常能揭示学习过程中哪个部分需要更多关注。',
    sample: 'For me, making mistakes is not something to fear, because it often reveals which part of the learning process needs more attention.',
    alternatives: [],
    keyPhrases: ['making', 'mistakes', 'something', 'fear', 'reveals', 'learning', 'process', 'attention'],
    tip: 'because 引导原因，which part 引导宾语从句；动名词短语 making mistakes 作句子主语。',
    category: '生活表达',
  },
]
