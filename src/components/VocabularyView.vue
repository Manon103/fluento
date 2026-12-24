<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Check,
  ExternalLink,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-vue-next'
import { loadVocabulary, removeVocabulary, type SavedVocabulary } from '../services/vocabulary'

const emit = defineEmits<{ back: []; openReading: [] }>()
const words = ref<SavedVocabulary[]>(loadVocabulary())
const query = ref('')
const reviewing = ref(false)
const reviewIndex = ref(0)
const revealed = ref(false)
const reviewFinished = ref(false)
const mastered = ref(0)
const message = ref('')

const filteredWords = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return words.value
  return words.value.filter(item => `${item.word} ${item.meaning}`.toLowerCase().includes(keyword))
})
const reviewWord = computed(() => words.value[reviewIndex.value])

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '已收藏' : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}

function speak(text: string) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = 0.86
  window.speechSynthesis.speak(utterance)
}

function removeWord(word: string) {
  if (!removeVocabulary(word)) {
    message.value = '浏览器暂时无法保存更改，请检查存储权限。'
    return
  }
  words.value = loadVocabulary()
  message.value = `已移除 ${word}`
}

function startReview() {
  if (!words.value.length) return
  query.value = ''
  reviewIndex.value = 0
  revealed.value = false
  reviewFinished.value = false
  mastered.value = 0
  reviewing.value = true
}

function nextReview(isMastered: boolean) {
  if (isMastered) mastered.value += 1
  if (reviewIndex.value === words.value.length - 1) {
    window.speechSynthesis?.cancel()
    reviewFinished.value = true
    return
  }
  reviewIndex.value += 1
  revealed.value = false
}

function leaveReview() {
  window.speechSynthesis?.cancel()
  reviewing.value = false
}

onUnmounted(() => window.speechSynthesis?.cancel())
</script>

<template>
  <div class="exercise-view vocabulary-view">
    <div class="exercise-topline">
      <button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回学习首页</button>
      <button v-if="reviewing" class="extra-button" @click="leaveReview"><X :size="15" /> 退出复习</button>
    </div>

    <header class="exercise-header">
      <div>
        <span class="exercise-kicker"><BookMarked :size="16" /> MY VOCABULARY</span>
        <h1>我的生词本</h1>
        <p>把阅读中遇到的词留下来，在例句里真正记住它。</p>
      </div>
      <span class="vocabulary-total"><strong>{{ words.length }}</strong> 个生词</span>
    </header>

    <p v-if="message" class="vocabulary-message" role="status">{{ message }}</p>

    <template v-if="!reviewing">
      <div v-if="words.length" class="vocabulary-toolbar">
        <label class="vocabulary-search">
          <Search :size="17" />
          <input v-model="query" aria-label="搜索生词或释义" placeholder="搜索单词或释义" />
          <button v-if="query" aria-label="清空生词搜索" @click="query = ''"><X :size="15" /></button>
        </label>
        <button class="primary-button" @click="startReview"><Play :size="16" /> 开始复习</button>
      </div>

      <section v-if="!words.length" class="vocabulary-empty">
        <span><BookMarked :size="32" /></span>
        <p class="eyebrow">BUILD YOUR WORD BANK</p>
        <h2>从一个值得记住的词开始。</h2>
        <p>阅读文章时点击带下划线的单词，查询释义后即可加入生词本。内容只保存在当前浏览器中。</p>
        <button class="primary-button" @click="emit('openReading')">去阅读里找生词 <ArrowRight :size="17" /></button>
      </section>

      <section v-else-if="!filteredWords.length" class="vocabulary-empty compact">
        <Search :size="28" />
        <h2>没有找到相关生词</h2>
        <p>试试输入英文单词或释义中的关键词。</p>
        <button class="secondary-button" @click="query = ''">查看全部生词</button>
      </section>

      <div v-else class="vocabulary-grid">
        <article v-for="item in filteredWords" :key="item.word" class="saved-word-card">
          <div class="saved-word-heading">
            <div><h2>{{ item.word }}</h2><span>{{ item.phonetic }}</span></div>
            <div>
              <button :aria-label="`播放 ${item.word} 的发音`" title="播放发音" @click="speak(item.word)"><Volume2 :size="18" /></button>
              <button class="delete-word" :aria-label="`从生词本删除 ${item.word}`" title="删除生词" @click="removeWord(item.word)"><Trash2 :size="17" /></button>
            </div>
          </div>
          <p class="saved-word-meaning">{{ item.meaning }}</p>
          <blockquote>{{ item.example }}</blockquote>
          <footer>
            <span>收藏于 {{ formatDate(item.savedAt) }}</span>
            <a v-if="item.sourceUrl" :href="item.sourceUrl" target="_blank" rel="noopener noreferrer">{{ item.sourceTitle }} <ExternalLink :size="12" /></a>
            <span v-else>{{ item.sourceTitle }}</span>
          </footer>
        </article>
      </div>
    </template>

    <section v-else-if="!reviewFinished && reviewWord" class="review-card">
      <div class="review-progress"><span>复习 {{ reviewIndex + 1 }} / {{ words.length }}</span><span>先回忆，再看释义</span></div>
      <div class="exercise-progress"><i :style="{ width: `${((reviewIndex + 1) / words.length) * 100}%` }"></i></div>
      <div class="review-prompt">
        <span>还认识这个词吗？</span>
        <h2>{{ reviewWord.word }}</h2>
        <p>{{ reviewWord.phonetic }}</p>
        <button aria-label="播放复习单词发音" @click="speak(reviewWord.word)"><Volume2 :size="20" /> 听发音</button>
      </div>
      <transition name="fade">
        <div v-if="revealed" class="review-answer">
          <strong>{{ reviewWord.meaning }}</strong>
          <p>{{ reviewWord.example }}</p>
        </div>
      </transition>
      <div class="review-actions">
        <button v-if="!revealed" class="primary-button" @click="revealed = true">显示释义 <ArrowRight :size="17" /></button>
        <template v-else>
          <button class="secondary-button" @click="nextReview(false)"><RotateCcw :size="16" /> 还不熟</button>
          <button class="primary-button" @click="nextReview(true)"><Check :size="17" /> 已掌握</button>
        </template>
      </div>
    </section>

    <section v-else class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">REVIEW COMPLETE</p>
      <h1>每多回忆一次，印象就更深一点。</h1>
      <p>本轮复习了 {{ words.length }} 个生词，其中 {{ mastered }} 个标记为已掌握。</p>
      <div class="result-score"><strong>{{ words.length }}</strong><span>完成复习</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="startReview"><RotateCcw :size="17" /> 再复习一轮</button><button class="primary-button" @click="leaveReview">返回生词本 <ArrowRight :size="17" /></button></div>
    </section>
  </div>
</template>
