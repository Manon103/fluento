import type { Skill } from '../data/lessons'
import { localDateKey } from './daily'

const STORAGE_KEY = 'fluento-learning-progress-v2'
export const DAILY_GOAL = 20

export interface DayProgress {
  minutes: number
  sessions: number
  completed: Skill[]
}

export interface LearningProgress {
  totalMinutes: number
  totalSessions: number
  learnedWords: number
  streak: number
  lastStudyDate: string | null
  daily: Record<string, DayProgress>
}

const EMPTY_PROGRESS: LearningProgress = {
  totalMinutes: 0,
  totalSessions: 0,
  learnedWords: 0,
  streak: 0,
  lastStudyDate: null,
  daily: {},
}

function offsetDateKey(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return localDateKey(date)
}

export function loadProgress(): LearningProgress {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<LearningProgress> | null
    if (!stored || typeof stored.totalMinutes !== 'number' || typeof stored.totalSessions !== 'number' || !stored.daily || typeof stored.daily !== 'object') return { ...EMPTY_PROGRESS }
    const lastStudyDate = typeof stored.lastStudyDate === 'string' ? stored.lastStudyDate : null
    const activeStreak = lastStudyDate && (lastStudyDate === localDateKey() || lastStudyDate === offsetDateKey(-1))
    return {
      totalMinutes: Math.max(0, stored.totalMinutes),
      totalSessions: Math.max(0, stored.totalSessions),
      learnedWords: Math.max(0, Number(stored.learnedWords) || 0),
      streak: activeStreak ? Math.max(0, Number(stored.streak) || 0) : 0,
      lastStudyDate,
      daily: stored.daily as Record<string, DayProgress>,
    }
  } catch {
    return { ...EMPTY_PROGRESS }
  }
}

export function recordPractice(progress: LearningProgress): LearningProgress {
  const date = localDateKey()
  const current = progress.daily[date] || { minutes: 0, sessions: 0, completed: [] }
  let streak = progress.streak
  if (progress.lastStudyDate !== date) {
    streak = progress.lastStudyDate === offsetDateKey(-1) ? Math.max(1, progress.streak + 1) : 1
  }
  const next: LearningProgress = {
    ...progress,
    totalMinutes: progress.totalMinutes + 1,
    streak,
    lastStudyDate: date,
    daily: {
      ...progress.daily,
      [date]: { ...current, minutes: current.minutes + 1 },
    },
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    return next
  }
  return next
}

export function recordSession(progress: LearningProgress, skill: Skill, countedMinutes = 0): LearningProgress {
  const date = localDateKey()
  const sessionMinutes = { listening: 8, reading: 6, writing: 10, ielts: 12 }[skill]
  const minutes = Math.max(0, sessionMinutes - countedMinutes)
  const words = { listening: 6, reading: 8, writing: 5, ielts: 6 }[skill]
  const current = progress.daily[date] || { minutes: 0, sessions: 0, completed: [] }
  let streak = progress.streak
  if (progress.lastStudyDate !== date) {
    streak = progress.lastStudyDate === offsetDateKey(-1) ? Math.max(1, progress.streak + 1) : 1
  }
  const next: LearningProgress = {
    ...progress,
    totalMinutes: progress.totalMinutes + minutes,
    totalSessions: progress.totalSessions + 1,
    learnedWords: progress.learnedWords + words,
    streak,
    lastStudyDate: date,
    daily: {
      ...progress.daily,
      [date]: {
        minutes: current.minutes + minutes,
        sessions: current.sessions + 1,
        completed: current.completed.includes(skill) ? current.completed : [...current.completed, skill],
      },
    },
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    return next
  }
  return next
}

export function dayProgress(progress: LearningProgress, date = localDateKey()): DayProgress {
  return progress.daily[date] || { minutes: 0, sessions: 0, completed: [] }
}

export function currentWeekMinutes(progress: LearningProgress) {
  const monday = new Date()
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return progress.daily[localDateKey(date)]?.minutes || 0
  })
}
