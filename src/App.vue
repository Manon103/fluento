<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import {
  Bell,
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  GraduationCap,
  Headphones,
  Home,
  Leaf,
  Menu,
  PenLine,
  Search,
  Target,
  X,
} from 'lucide-vue-next'
import DashboardView from './components/DashboardView.vue'
import IeltsView from './components/IeltsView.vue'
import ListeningView from './components/ListeningView.vue'
import ReadingView from './components/ReadingView.vue'
import VocabularyView from './components/VocabularyView.vue'
import WritingView from './components/WritingView.vue'
import type { Skill } from './data/lessons'
import { currentWeekMinutes, DAILY_GOAL, dayProgress, loadProgress, recordPractice, recordSession, type LearningProgress } from './services/progress'

type View = 'dashboard' | 'vocabulary' | Skill

const view = ref<View>('dashboard')
const sidebarOpen = ref(false)
const searchQuery = ref('')
const searchOpen = ref(false)
const searchInput = ref<HTMLInputElement>()
const notificationsOpen = ref(false)
const toast = ref('')
const learningProgress = ref<LearningProgress>(loadProgress())
const practiceMinutes = ref(0)
const todayProgress = computed(() => dayProgress(learningProgress.value))
const completed = computed(() => todayProgress.value.completed)
const weekMinutes = computed(() => currentWeekMinutes(learningProgress.value))

const navItems: { id: View; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: '学习首页', icon: Home },
  { id: 'listening', label: '听力听写', icon: Headphones },
  { id: 'reading', label: '阅读理解', icon: BookOpen },
  { id: 'writing', label: '中译英写作', icon: PenLine },
  { id: 'vocabulary', label: '我的生词本', icon: BookMarked },
  { id: 'ielts', label: '雅思专项', icon: GraduationCap },
]
const searchItems: { view: View; title: string; subtitle: string; icon: typeof Home }[] = [
  { view: 'listening', title: '六级+ 听力听写', subtitle: '生活优先 · 职场为辅 · 每日更新', icon: Headphones },
  { view: 'reading', title: '雅思难度 · 原版阅读', subtitle: 'Longreads · 主旨判断 · 段落定位 · 收藏生词', icon: BookOpen },
  { view: 'writing', title: '六级+ 中译英', subtitle: 'Tatoeba · 长难句表达', icon: PenLine },
  { view: 'vocabulary', title: '我的生词本', subtitle: '本地保存 · 单词复习 · 发音', icon: BookMarked },
  { view: 'ielts', title: '雅思专项训练', subtitle: '每日听力 · 原版阅读 · 中译英表达', icon: GraduationCap },
]
const searchResults = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return searchItems
  return searchItems.filter(item => `${item.title} ${item.subtitle}`.toLowerCase().includes(query))
})
const today = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())

function navigate(target: View) {
  window.speechSynthesis?.cancel()
  if (view.value !== target) practiceMinutes.value = 0
  view.value = target
  sidebarOpen.value = false
  searchOpen.value = false
  notificationsOpen.value = false
  searchQuery.value = ''
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function practiceSession() {
  practiceMinutes.value += 1
  learningProgress.value = recordPractice(learningProgress.value)
}

function completeSession(skill: Skill, extra = false) {
  learningProgress.value = recordSession(learningProgress.value, skill, practiceMinutes.value)
  practiceMinutes.value = 0
  const label = { listening: '听力听写', reading: '阅读理解', writing: '中译英写作', ielts: '雅思专项训练' }[skill]
  toast.value = `${label}${extra ? '加练' : ''}已完成，累计学习 ${learningProgress.value.totalMinutes} 分钟`
  window.setTimeout(() => { toast.value = '' }, 3500)
}

function handleSearchShortcut(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchOpen.value = true
    nextTick(() => searchInput.value?.focus())
  }
}

onMounted(() => window.addEventListener('keydown', handleSearchShortcut))
onUnmounted(() => window.removeEventListener('keydown', handleSearchShortcut))

function hideSearchSoon() {
  window.setTimeout(() => { searchOpen.value = false }, 120)
}
</script>

<template>
  <div class="app-shell">
    <div v-if="sidebarOpen" class="sidebar-backdrop" @click="sidebarOpen = false"></div>
    <aside id="learning-sidebar" class="sidebar" :class="{ open: sidebarOpen }">
      <div class="brand" role="button" tabindex="0" aria-label="返回学习首页" @click="navigate('dashboard')" @keydown.enter="navigate('dashboard')">
        <span class="brand-mark"><Leaf :size="25" :stroke-width="2.2" /></span>
        <span><strong>fluento</strong><small>每天进步一点</small></span>
      </div>
      <button class="sidebar-close" aria-label="关闭导航" @click="sidebarOpen = false"><X :size="20" /></button>

      <nav class="main-nav" aria-label="主导航">
        <span class="nav-label">学习空间</span>
        <button
          v-for="item in navItems"
          :key="item.id"
          :class="{ active: view === item.id }"
          @click="navigate(item.id)"
        >
          <component :is="item.icon" :size="19" :stroke-width="1.9" />
          <span>{{ item.label }}</span>
          <i v-if="view === item.id"></i>
        </button>
      </nav>

      <div class="sidebar-spacer"></div>
      <section class="sidebar-goal">
        <div class="sidebar-goal-title"><span><Target :size="16" /> 今日目标</span><strong>{{ Math.min(100, Math.round((todayProgress.minutes / DAILY_GOAL) * 100)) }}%</strong></div>
        <div class="sidebar-track"><i :style="{ width: `${Math.min(100, (todayProgress.minutes / DAILY_GOAL) * 100)}%` }"></i></div>
        <p>已学习 {{ todayProgress.minutes }} 分钟<span>目标 {{ DAILY_GOAL }} 分钟</span></p>
      </section>
    </aside>

    <div class="main-shell">
      <header class="topbar">
        <button class="mobile-menu" aria-label="打开导航" aria-controls="learning-sidebar" :aria-expanded="sidebarOpen" @click="sidebarOpen = true"><Menu :size="22" /></button>
        <div class="topbar-context"><span>学习空间</span><ChevronRight :size="13" /><strong>{{ navItems.find(item => item.id === view)?.label }}</strong></div>
        <div class="topbar-actions">
          <div class="search-box" :class="{ focused: searchOpen }">
            <Search :size="17" />
            <input ref="searchInput" v-model="searchQuery" aria-label="搜索课程和练习" placeholder="搜索课程或练习" @focus="searchOpen = true" @focusout="hideSearchSoon" @keydown.esc="searchOpen = false" />
            <button v-if="searchQuery" aria-label="清空搜索" @mousedown.prevent="searchQuery = ''"><X :size="15" /></button>
            <kbd>Ctrl K</kbd>
            <div v-if="searchOpen" class="search-results">
              <span class="search-result-label">{{ searchQuery ? '搜索结果' : '快速开始' }}</span>
              <button v-for="item in searchResults" :key="item.view" @mousedown.prevent="navigate(item.view)">
                <span><component :is="item.icon" :size="17" /></span><div><strong>{{ item.title }}</strong><small>{{ item.subtitle }}</small></div><ChevronRight :size="15" />
              </button>
              <p v-if="!searchResults.length">没有找到相关内容，试试“听力”或“写作”。</p>
            </div>
          </div>
          <div class="notification-wrap">
            <button class="notification-button" aria-label="查看学习通知" :class="{ active: notificationsOpen }" @click="notificationsOpen = !notificationsOpen"><Bell :size="19" /><i></i></button>
            <div v-if="notificationsOpen" class="notification-popover">
              <div><strong>学习通知</strong><button aria-label="关闭学习通知" @click="notificationsOpen = false"><X :size="15" /></button></div>
              <p><span><Target :size="16" /></span><span><strong>今日目标{{ todayProgress.minutes >= DAILY_GOAL ? '已完成' : '进行中' }}</strong><small>{{ todayProgress.minutes >= DAILY_GOAL ? '今天的学习目标已达成，明天也继续保持。' : `再学习 ${DAILY_GOAL - todayProgress.minutes} 分钟，就能完成今日目标。` }}</small></span></p>
              <p><span><Check :size="16" /></span><span><strong>连续学习 {{ learningProgress.streak }} 天</strong><small>完成任意一组练习后，连续天数会写入浏览器。</small></span></p>
            </div>
          </div>
          <span class="topbar-date">{{ today }}</span>
        </div>
      </header>

      <main class="main-content">
        <DashboardView
          v-if="view === 'dashboard'"
          :minutes="todayProgress.minutes"
          :goal="DAILY_GOAL"
          :streak="learningProgress.streak"
          :learned-words="learningProgress.learnedWords"
          :total-minutes="learningProgress.totalMinutes"
          :total-sessions="learningProgress.totalSessions"
          :week-minutes="weekMinutes"
          :completed="completed"
          @navigate="navigate"
        />
        <ListeningView v-else-if="view === 'listening'" @back="navigate('dashboard')" @practice="practiceSession" @complete="completeSession('listening', $event)" />
        <ReadingView v-else-if="view === 'reading'" @back="navigate('dashboard')" @practice="practiceSession" @complete="completeSession('reading', $event)" />
        <WritingView v-else-if="view === 'writing'" @back="navigate('dashboard')" @practice="practiceSession" @complete="completeSession('writing', $event)" />
        <VocabularyView v-else-if="view === 'vocabulary'" @back="navigate('dashboard')" @open-reading="navigate('reading')" />
        <IeltsView v-else @back="navigate('dashboard')" @practice="practiceSession" @complete="completeSession('ielts', $event)" />
      </main>
    </div>

    <transition name="toast">
      <div v-if="toast" class="toast-message"><span><Check :size="17" /></span>{{ toast }}</div>
    </transition>
  </div>
</template>
