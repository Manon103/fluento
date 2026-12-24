import type { Skill } from './lessons'

export type IeltsModule = Exclude<Skill, 'ielts'>

export interface IeltsQuestion {
  id: string
  module: IeltsModule
  eyebrow: string
  prompt: string
  audioText?: string
  audioUrl?: string
  passage?: string
  mode?: 'translation'
  keyPhrases?: string[]
  sampleAnswer?: string
  options: string[]
  answer: number
  explanation: string
  source?: {
    label: string
    url: string
  }
}

export const ieltsQuestions: IeltsQuestion[] = [
  {
    id: 'listening-library',
    module: 'listening',
    eyebrow: '听力 · 同义替换',
    prompt: '关于图书馆翻新期间开放情况，说话者的意思是什么？',
    audioText: 'The library will remain open throughout the refurbishment, although the main reading room will be unavailable for several weeks.',
    options: ['图书馆将全面关闭数周', '图书馆仍开放，但主阅览室暂不可用', '只有主阅览室继续开放', '翻新工作已经提前结束'],
    answer: 1,
    explanation: 'remain open 对应“仍开放”，main reading room will be unavailable 对应“主阅览室暂不可用”。雅思听力常用不同措辞表达同一信息。',
  },
  {
    id: 'listening-walk',
    module: 'listening',
    eyebrow: '听力 · 同义替换',
    prompt: '说话者在天气温和时会怎样去超市？',
    audioText: 'Rather than driving to the supermarket, I have started walking there whenever the weather is mild.',
    options: ['开车前往', '步行前往', '乘坐公共交通', '改为网上购物'],
    answer: 1,
    explanation: 'rather than driving 表示“而不是开车”，walking there 与 go there on foot 是同义替换，因此答案是“步行前往”。',
  },
  {
    id: 'reading-market-profit',
    module: 'reading',
    eyebrow: '阅读 · TRUE / FALSE / NOT GIVEN',
    prompt: 'Riverside Market was profitable during its first year.',
    passage: 'Riverside Market opened in 2018 with twelve independent food stalls. It attracted more visitors than its organisers had expected, and within two years the site had become a regular meeting place for local families. Saturday workshops were later introduced after residents asked for more community activities.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'],
    answer: 2,
    explanation: '原文只说访客数量超出预期，并未提供收入、成本或利润信息。不能由“受欢迎”推断“盈利”，所以是 NOT GIVEN。',
  },
  {
    id: 'reading-market-workshops',
    module: 'reading',
    eyebrow: '阅读 · TRUE / FALSE / NOT GIVEN',
    prompt: 'The Saturday workshops were added in response to requests from local people.',
    passage: 'Riverside Market opened in 2018 with twelve independent food stalls. It attracted more visitors than its organisers had expected, and within two years the site had become a regular meeting place for local families. Saturday workshops were later introduced after residents asked for more community activities.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'],
    answer: 0,
    explanation: 'in response to requests from local people 与原文 after residents asked for more community activities 意思一致，所以是 TRUE。',
  },
  {
    id: 'reading-market-launch',
    module: 'reading',
    eyebrow: '阅读 · TRUE / FALSE / NOT GIVEN',
    prompt: 'The market had fewer than ten stalls when it opened.',
    passage: 'Riverside Market opened in 2018 with twelve independent food stalls. It attracted more visitors than its organisers had expected, and within two years the site had become a regular meeting place for local families. Saturday workshops were later introduced after residents asked for more community activities.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN'],
    answer: 1,
    explanation: '题干说开业时少于十个摊位，但原文明确写的是 twelve independent food stalls，信息相互矛盾，所以是 FALSE。',
  },
  {
    id: 'writing-evidence',
    module: 'writing',
    eyebrow: '写作 · 学术表达',
    prompt: '在讨论“远程办公可能提高部分员工的效率”时，哪一句更符合严谨、留有余地的学术写作？',
    options: [
      'Remote working obviously makes every employee more productive.',
      'Remote working may improve productivity for some employees, depending on their role and working environment.',
      'Nobody can deny that remote working is the best solution for all companies.',
      'Remote working is fantastic and offices are totally useless.',
    ],
    answer: 1,
    explanation: 'may、some 和 depending on 限定了结论的适用范围，避免 every、all、nobody can deny 等无法充分证明的绝对表达。',
  },
  {
    id: 'writing-linking',
    module: 'writing',
    eyebrow: '写作 · 学术表达',
    prompt: '要表达“公共交通投资能减少拥堵；但还需配合合理票价”，哪一句衔接最自然？',
    options: [
      'Investment in public transport can reduce congestion; nevertheless, affordable fares are also necessary.',
      'Investment in public transport can reduce congestion; for example, affordable fares are also necessary.',
      'Investment in public transport can reduce congestion; similarly, affordable fares are also necessary.',
      'Investment in public transport can reduce congestion; because, affordable fares are also necessary.',
    ],
    answer: 0,
    explanation: 'nevertheless 表示“尽管如此”，能准确连接减少拥堵与仍需合理票价之间的让步关系；for example 和 similarly 不符合这里的逻辑。',
  },
]

export const ieltsModuleLabels: Record<IeltsModule, string> = {
  listening: '听力理解',
  reading: '阅读原文理解',
  writing: '写作表达',
}
