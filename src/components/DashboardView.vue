<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Flame,
  GraduationCap,
  Headphones,
  PenLine,
  Play,
  Sparkles,
  Target,
} from 'lucide-vue-next'
import type { Skill } from '../data/lessons'

const props = defineProps<{
  minutes: number
  goal: number
  streak: number
  learnedWords: number
  totalMinutes: number
  totalSessions: number
  weekMinutes: number[]
  completed: Skill[]
}>()

const emit = defineEmits<{
  navigate: [target: Skill | 'vocabulary']
}>()

const coverImage = `${import.meta.env.BASE_URL}images/study-desk.jpg`

const progress = computed(() => Math.min(100, Math.round((props.minutes / props.goal) * 100)))
const dailyCompleted = computed(() => props.completed.filter(skill => skill !== 'ielts'))
const courseProgress = computed(() => Math.round((dailyCompleted.value.length / 3) * 100))
const weekTotal = computed(() => props.weekMinutes.reduce((sum, minutes) => sum + minutes, 0))
const weekHours = computed(() => Math.floor(weekTotal.value / 60))
const weekRemainder = computed(() => weekTotal.value % 60)
const todayIndex = (new Date().getDay() + 6) % 7
const week = computed(() => props.weekMinutes.map((minutes, index) => ({
  minutes,
  height: minutes ? Math.max(8, Math.round((minutes / Math.max(props.goal, ...props.weekMinutes)) * 100)) : 0,
  active: index === todayIndex,
})))
const lessons = [
  {
    skill: 'listening' as Skill,
    title: '六级+ 听力长难句',
    subtitle: '生活表达优先 · 每日 6 句，可自主加练',
    time: '8 分钟',
    icon: Headphones,
    className: 'mint',
  },
  {
    skill: 'reading' as Skill,
    title: '六级+ 原版生活阅读',
    subtitle: 'Longreads 每日文章 · 语境细节理解',
    time: '6 分钟',
    icon: BookOpen,
    className: 'orange',
  },
  {
    skill: 'writing' as Skill,
    title: '六级+ 中译英表达',
    subtitle: 'Tatoeba 长难句 · 每日 3 句，可自主加练',
    time: '10 分钟',
    icon: PenLine,
    className: 'blue',
  },
]
</script>

<template>
  <div class="dashboard-view">
    <section class="page-intro">
      <div>
        <p class="eyebrow">YOUR ENGLISH JOURNEY</p>
        <h1>今天，也离流利更近一步。</h1>
        <p>以真实生活语料为主，用适合自己的节奏持续进阶。</p>
      </div>
      <div class="streak-chip"><Flame :size="18" /> 连续学习 <strong>{{ streak }}</strong> 天</div>
    </section>

    <section class="continue-card">
      <div class="continue-copy">
        <div class="continue-label"><span>DAILY IMMERSION</span><span class="level-dot">六级+</span></div>
        <h2>Real stories,<br />richer English.</h2>
        <p>从日常生活到职场沟通，在真实语境里理解复杂表达。</p>
        <div class="continue-bottom">
          <button class="light-primary" @click="emit('navigate', 'listening')">
            <span class="play-disc"><Play :size="15" fill="currentColor" /></span>
            继续学习
            <ArrowRight :size="17" />
          </button>
          <div class="course-progress">
            <span>今日课程</span>
            <div class="thin-track"><i :style="{ width: `${courseProgress}%` }"></i></div>
            <strong>{{ courseProgress }}%</strong>
          </div>
        </div>
      </div>
      <div class="continue-image">
        <img :src="coverImage" alt="桌面上的书本与英语学习笔记" />
        <div class="expression-note">
          <span>学习节奏</span>
          <strong>“A little more, if you like.”</strong>
          <small>完成今日计划后，也可以自主加练。</small>
        </div>
      </div>
    </section>

    <div class="dashboard-grid">
      <section class="panel today-panel">
        <div class="section-heading">
          <div>
            <h2>今日学习</h2>
            <p>3 个六级+ 练习，题库每天更新</p>
          </div>
          <span class="soft-badge">{{ dailyCompleted.length }}/3 已完成</span>
        </div>
        <div class="lesson-list">
          <button
            v-for="lesson in lessons"
            :key="lesson.skill"
            class="lesson-row"
            @click="emit('navigate', lesson.skill)"
          >
            <span class="lesson-icon" :class="lesson.className">
              <component :is="lesson.icon" :size="22" :stroke-width="1.8" />
            </span>
            <span class="lesson-info">
              <strong>{{ lesson.title }}</strong>
              <small>{{ lesson.subtitle }}</small>
            </span>
            <span class="lesson-meta"><Clock3 :size="14" /> {{ lesson.time }}</span>
            <span v-if="dailyCompleted.includes(lesson.skill)" class="lesson-done"><Check :size="16" /> 已完成</span>
            <span v-else class="lesson-start">开始 <ChevronRight :size="16" /></span>
          </button>
        </div>
      </section>

      <aside class="panel week-panel">
        <div class="section-heading compact">
          <div><h2>本周进度</h2><p>来自浏览器中的真实学习记录</p></div>
          <span class="trend">本地记录</span>
        </div>
        <div class="week-total"><strong>{{ weekHours }}<small>h</small> {{ weekRemainder }}<small>min</small></strong><span>本周累计</span></div>
        <div class="week-chart" aria-label="本周每日学习时长柱状图">
          <div v-for="(day, index) in week" :key="index" class="day-column" :title="`${day.minutes} 分钟`">
            <div class="bar-track"><i :class="{ active: day.active }" :style="{ height: `${day.height}%` }"></i></div>
            <span :class="{ active: day.active }">{{ ['一', '二', '三', '四', '五', '六', '日'][index] }}</span>
          </div>
        </div>
        <div class="daily-goal">
          <div class="goal-ring" :style="{ background: `conic-gradient(#ef935d ${progress}%, #f1eee7 0)` }">
            <div><Target :size="18" /><strong>{{ progress }}%</strong></div>
          </div>
          <div><span>今日目标</span><strong>{{ minutes }} / {{ goal }} 分钟</strong><small>{{ progress >= 100 ? '目标已达成，做得漂亮！' : `再学 ${goal - minutes} 分钟完成目标` }}</small></div>
        </div>
      </aside>
    </div>

    <section class="skills-section">
      <div class="section-heading outside">
        <div><h2>专项练习</h2><p>完成每日计划后，可继续从题库加练</p></div>
        <button class="text-button" @click="emit('navigate', 'vocabulary')">打开我的生词本 <ArrowRight :size="16" /></button>
      </div>
      <div class="skill-cards">
        <button class="skill-card listening" @click="emit('navigate', 'listening')">
          <span class="skill-card-icon"><Headphones :size="24" /></span>
          <span class="skill-card-copy"><small>LISTENING</small><strong>听力听写</strong><span>六级长难句，真人与合成发音</span></span>
          <span class="round-arrow"><ArrowRight :size="18" /></span>
        </button>
        <button class="skill-card reading" @click="emit('navigate', 'reading')">
          <span class="skill-card-icon"><BookOpen :size="24" /></span>
          <span class="skill-card-copy"><small>READING</small><strong>阅读理解</strong><span>真实原版文章，生活题材优先</span></span>
          <span class="round-arrow"><ArrowRight :size="18" /></span>
        </button>
        <button class="skill-card writing" @click="emit('navigate', 'writing')">
          <span class="skill-card-icon"><PenLine :size="24" /></span>
          <span class="skill-card-copy"><small>WRITING</small><strong>中译英写作</strong><span>复杂句组织与地道表达</span></span>
          <span class="round-arrow"><ArrowRight :size="18" /></span>
        </button>
        <button class="skill-card ielts" @click="emit('navigate', 'ielts')">
          <span class="skill-card-icon"><GraduationCap :size="24" /></span>
          <span class="skill-card-copy"><small>IELTS</small><strong>雅思专项训练</strong><span>同义替换、阅读判断与学术表达</span></span>
          <span class="round-arrow"><ArrowRight :size="18" /></span>
        </button>
      </div>
    </section>

    <div class="learning-note"><Sparkles :size="16" /><span>累计 {{ totalMinutes }} 分钟 · 完成 {{ totalSessions }} 组练习</span><span class="word-count">已积累 {{ learnedWords }} 个单词</span></div>
  </div>
</template>
