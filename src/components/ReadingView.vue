<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ExternalLink,
  Lightbulb,
  Plus,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-vue-next'
import type { ReadingArticle } from '../data/lessons'
import { getDailyReadingArticle, getMoreReadingArticle, type DailyReadingResult } from '../services/reading'
import { hasVocabulary, removeVocabulary, saveVocabulary, vocabularyWordFromSelection } from '../services/vocabulary'

const emit = defineEmits<{
  back: []
  complete: [extra?: boolean]
  practice: []
}>()
const article = ref<ReadingArticle | null>(null)
const dailyDate = ref('')
const loading = ref(true)
const extraLoading = ref(false)
const extraRound = ref(0)
const isFallback = ref(false)
const loadMessage = ref('')
const questionIndex = ref(0)
const selected = ref<number | null>(null)
const checked = ref(false)
const results = ref<boolean[]>([])
const finished = ref(false)
const selectedWord = ref('')
const wordLoading = ref(false)
const wordError = ref('')
const wordDetail = ref<{ word: string; phonetic: string; meaning: string; example: string } | null>(null)
const wordSaved = ref(false)
const vocabularyMessage = ref('')
const isReading = ref(false)
const articleBody = ref<HTMLElement>()
const wordMenuElement = ref<HTMLElement>()
const wordMenu = ref<{ word: string; x: number; y: number; saved: boolean } | null>(null)
const seenArticleIds = new Set<string>()
const creditedQuestionKeys = new Set<string>()
let disposed = false

const question = computed(() => article.value!.questions[questionIndex.value])
const correctTotal = computed(() => results.value.filter(Boolean).length)
const readingMinutes = computed(() => Math.max(4, Math.ceil((article.value?.wordCount || 240) / 180)))
const advancedWords = computed(() => new Set((article.value?.paragraphs.join(' ').match(/[A-Za-z][A-Za-z'-]*/g) || [])
  .filter(word => word.length >= 8)
  .map(word => word.toLowerCase())
  .slice(0, 18)))
const dailyLabel = computed(() => {
  const [, month, day] = dailyDate.value.split('-')
  return `${Number(month)}月${Number(day)}日`
})
const lessonLabel = computed(() => extraRound.value ? `自主加练 · 第 ${extraRound.value} 篇` : `${dailyLabel.value} · 每日文章`)
const questionKindLabel = computed(() => ({
  'main-idea': '雅思式 · 全文主旨',
  'true-false-not-given': '雅思式 · TRUE / FALSE / NOT GIVEN',
  'matching-information': '雅思式 · 段落信息定位',
  'supported-claim': '雅思式 · 细节与逻辑判断',
  inference: '雅思式 · 推理判断',
}[question.value.kind]))

function paragraphParts(text: string) {
  return text.split(/([A-Za-z][A-Za-z'-]*)/).map(value => ({ value, key: value.toLowerCase() }))
}

function checkAnswer() {
  if (selected.value === null || checked.value) return
  checked.value = true
  results.value[questionIndex.value] = selected.value === question.value.answer
  const key = `${article.value!.id}-${questionIndex.value}`
  if (!creditedQuestionKeys.has(key)) {
    creditedQuestionKeys.add(key)
    emit('practice')
  }
}

function nextQuestion() {
  if (!article.value) return
  if (questionIndex.value === article.value.questions.length - 1) {
    finished.value = true
    emit('complete', extraRound.value > 0)
    return
  }
  questionIndex.value += 1
  selected.value = null
  checked.value = false
}

function readAloud(text?: string) {
  if (!('speechSynthesis' in window) || !article.value) return
  if (isReading.value && !text) {
    window.speechSynthesis.cancel()
    isReading.value = false
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text || `${article.value.title}. ${article.value.paragraphs.join(' ')}`)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  utterance.onstart = () => { isReading.value = true }
  utterance.onend = () => { isReading.value = false }
  utterance.onerror = () => { isReading.value = false }
  window.speechSynthesis.speak(utterance)
}

function closeWordMenu() {
  wordMenu.value = null
}

async function openWordMenu(event: MouseEvent) {
  closeWordMenu()
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || !selection.anchorNode || !articleBody.value?.contains(selection.anchorNode)) return
  const word = vocabularyWordFromSelection(selection.toString())
  if (!word) return
  event.preventDefault()
  wordMenu.value = { word, x: event.clientX, y: event.clientY, saved: hasVocabulary(word) }
  await nextTick()
  const current = wordMenu.value
  const menu = wordMenuElement.value
  if (!current || current.word !== word || !menu) return
  const rect = menu.getBoundingClientRect()
  wordMenu.value = {
    ...current,
    x: Math.max(12, Math.min(current.x, window.innerWidth - rect.width - 12)),
    y: Math.max(12, Math.min(current.y, window.innerHeight - rect.height - 12)),
  }
  menu.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
}

async function saveSelectedWord() {
  const menu = wordMenu.value
  if (!menu) return
  closeWordMenu()
  await lookupWord(menu.word, true)
  if (selectedWord.value !== menu.word || !wordDetail.value) return
  if (menu.saved || wordSaved.value) {
    vocabularyMessage.value = '该词已在生词本中，无需重复添加。'
    return
  }
  toggleVocabulary()
}

function handleWordMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeWordMenu()
}

async function lookupWord(word: string, forceOpen = false) {
  if (!forceOpen && selectedWord.value === word) {
    selectedWord.value = ''
    return
  }
  selectedWord.value = word
  wordDetail.value = null
  wordError.value = ''
  vocabularyMessage.value = ''
  wordSaved.value = hasVocabulary(word)
  wordLoading.value = true
  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`)
    if (!response.ok) throw new Error('Dictionary request failed')
    const payload = await response.json()
    if (selectedWord.value !== word) return
    const entry = payload[0]
    const meaning = entry?.meanings?.[0]
    const definition = meaning?.definitions?.[0]
    wordDetail.value = {
      word: entry.word || word,
      phonetic: entry.phonetic || entry.phonetics?.find((item: { text?: string }) => item.text)?.text || '',
      meaning: `${meaning?.partOfSpeech || 'word'}. ${definition?.definition || '暂无释义'}`,
      example: definition?.example || '试着结合文章上下文理解这个词。',
    }
  } catch {
    if (selectedWord.value === word) wordError.value = '暂时无法查询释义，可以先结合上下文猜测词义。'
  } finally {
    if (selectedWord.value === word) wordLoading.value = false
  }
}

function toggleVocabulary() {
  if (!wordDetail.value || !article.value) return
  if (wordSaved.value) {
    if (removeVocabulary(wordDetail.value.word)) {
      wordSaved.value = false
      vocabularyMessage.value = '已从生词本移除。'
    } else {
      vocabularyMessage.value = '浏览器暂时无法保存更改，请检查存储权限。'
    }
    return
  }
  const saved = saveVocabulary({
    ...wordDetail.value,
    sourceTitle: article.value.title,
    sourceUrl: article.value.source?.url,
  })
  if (!saved) {
    vocabularyMessage.value = '暂时无法加入生词本，请检查浏览器存储权限。'
    return
  }
  wordSaved.value = true
  vocabularyMessage.value = '已加入生词本，可随时查看和复习。'
}

function resetSession() {
  closeWordMenu()
  questionIndex.value = 0
  creditedQuestionKeys.clear()
  selected.value = null
  checked.value = false
  results.value = []
  selectedWord.value = ''
  wordDetail.value = null
  wordSaved.value = false
  vocabularyMessage.value = ''
  finished.value = false
}

function applyResult(result: DailyReadingResult) {
  article.value = result.article
  dailyDate.value = result.date
  isFallback.value = result.isFallback
  loadMessage.value = result.message || ''
  seenArticleIds.add(result.article.id)
}

function restart() {
  window.speechSynthesis?.cancel()
  isReading.value = false
  resetSession()
}

async function loadMore() {
  if (loading.value || extraLoading.value) return
  window.speechSynthesis?.cancel()
  isReading.value = false
  extraLoading.value = true
  const result = await getMoreReadingArticle([...seenArticleIds])
  if (disposed) return
  applyResult(result)
  resetSession()
  extraRound.value += 1
  extraLoading.value = false
}

onMounted(async () => {
  window.addEventListener('click', closeWordMenu)
  window.addEventListener('scroll', closeWordMenu, true)
  window.addEventListener('resize', closeWordMenu)
  window.addEventListener('keydown', handleWordMenuKeydown)
  const result = await getDailyReadingArticle()
  if (disposed) return
  applyResult(result)
  loading.value = false
})

onUnmounted(() => {
  disposed = true
  window.removeEventListener('click', closeWordMenu)
  window.removeEventListener('scroll', closeWordMenu, true)
  window.removeEventListener('resize', closeWordMenu)
  window.removeEventListener('keydown', handleWordMenuKeydown)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div class="exercise-view reading-view">
    <div class="exercise-topline">
      <button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回今日计划</button>
      <button class="extra-button" :disabled="loading || extraLoading" title="从今日题库再读一篇" @click="loadMore"><Plus :size="16" /> {{ extraLoading ? '正在选文…' : '自主加练' }}</button>
    </div>

    <section v-if="loading" class="daily-loading" role="status">
      <span class="loading-spinner"></span>
      <h1>正在准备今日原版阅读</h1>
      <p>从 Longreads 选择原版长文，生成主旨、判断与段落定位题…</p>
    </section>

    <template v-else-if="!finished && article">
      <header class="exercise-header reading-header">
        <div>
          <span class="exercise-kicker"><BookOpen :size="16" /> IELTS-STYLE READING</span>
          <h1>阅读理解</h1>
          <p>真实原版长文，训练全文主旨、逻辑判断与跨段信息定位。</p>
        </div>
        <div class="reading-meta"><span><Clock3 :size="15" /> {{ readingMinutes }} 分钟</span><span>词汇量 {{ article.wordCount }}</span><span class="level-badge">雅思难度</span></div>
      </header>
      <div class="exercise-progress"><i :style="{ width: `${((questionIndex + 1) / article.questions.length) * 100}%` }"></i></div>
      <div class="daily-meta">
        <span><CalendarDays :size="15" /> {{ lessonLabel }}</span>
        <span v-if="!isFallback && article.source">内容来自 <a :href="article.source.url" target="_blank" rel="noopener noreferrer">Longreads <ExternalLink :size="12" /></a></span>
        <span v-else>内置练习 · 等待重新连接</span>
      </div>
      <p v-if="loadMessage" class="daily-warning">{{ loadMessage }}</p>

      <div class="reading-layout">
        <article class="article-card">
          <div class="article-category">{{ article.category }}<span>·</span>{{ article.level }}</div>
          <h2>{{ article.title }}</h2>
          <p class="article-subtitle">{{ article.subtitle }}</p>
          <button class="article-audio" @click="readAloud()"><Volume2 :size="16" /> {{ isReading ? '停止朗读' : '朗读全文' }}</button>
          <a v-if="article.source" class="article-source-link" :href="article.source.url" target="_blank" rel="noopener noreferrer">查看原文与出处 <ExternalLink :size="13" /></a>
          <div class="article-divider"><span></span><i></i><span></span></div>
          <div ref="articleBody" class="article-body" @contextmenu="openWordMenu">
            <p v-for="(paragraph, index) in article.paragraphs" :key="index">
              <template v-for="(part, partIndex) in paragraphParts(paragraph)" :key="partIndex">
                <button
                  v-if="advancedWords.has(part.key)"
                  class="vocab-word"
                  :class="{ selected: selectedWord === part.key }"
                  @click="lookupWord(part.key)"
                >{{ part.value }}</button>
                <span v-else>{{ part.value }}</span>
              </template>
            </p>
          </div>
          <div class="article-tip"><Lightbulb :size="15" /> 点击下划线长词查词；电脑端也可选中任意一个英文单词，右键加入生词本。</div>
          <transition name="fade">
            <div v-if="selectedWord" class="vocab-detail">
              <button class="vocab-close" aria-label="关闭单词释义" @click="selectedWord = ''"><X :size="16" /></button>
              <p v-if="wordLoading">正在查询 {{ selectedWord }}…</p>
              <template v-else-if="wordDetail">
                <div><strong>{{ wordDetail.word }}</strong><span>{{ wordDetail.phonetic }}</span><button aria-label="播放单词发音" @click="readAloud(wordDetail.word)"><Volume2 :size="16" /></button></div>
                <p>{{ wordDetail.meaning }}</p><small>{{ wordDetail.example }}</small>
                <button class="vocab-save" :class="{ saved: wordSaved }" :aria-pressed="wordSaved" @click="toggleVocabulary">
                  <BookmarkCheck v-if="wordSaved" :size="16" /><Bookmark v-else :size="16" />
                  {{ wordSaved ? '已收藏 · 点击取消' : '加入生词本' }}
                </button>
                <p v-if="vocabularyMessage" class="vocabulary-save-message" role="status">{{ vocabularyMessage }}</p>
              </template>
              <p v-else>{{ wordError }}</p>
            </div>
          </transition>
        </article>

        <aside class="question-card">
          <div class="question-count"><span>{{ questionKindLabel }}</span><strong>{{ questionIndex + 1 }} <small>/ {{ article.questions.length }}</small></strong></div>
          <h3>{{ question.question }}</h3>
          <div class="option-list">
            <button
              v-for="(option, index) in question.options"
              :key="option"
              class="answer-option"
              :class="{
                selected: selected === index,
                correct: checked && index === question.answer,
                wrong: checked && selected === index && index !== question.answer,
              }"
              :disabled="checked"
              @click="selected = index"
            >
              <span class="option-letter">{{ ['A', 'B', 'C', 'D'][index] }}</span>
              <span>{{ option }}</span>
              <Check v-if="checked && index === question.answer" :size="17" />
              <X v-if="checked && selected === index && index !== question.answer" :size="17" />
            </button>
          </div>
          <div v-if="checked" class="question-explanation" :class="selected === question.answer ? 'success' : 'partial'">
            <strong>{{ selected === question.answer ? '回答正确' : '回到原文，再核对上下文' }}</strong>
            <p>{{ question.explanation }}</p>
          </div>
          <div class="question-actions">
            <button v-if="!checked" class="primary-button full" :disabled="selected === null" @click="checkAnswer">确认答案 <CheckCircle2 :size="17" /></button>
            <button v-else class="primary-button full" @click="nextQuestion">{{ questionIndex === article.questions.length - 1 ? '查看练习结果' : '下一题' }} <ArrowRight :size="17" /></button>
          </div>
        </aside>
      </div>
    </template>

    <section v-else-if="article" class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">READING COMPLETE</p>
      <h1>读懂一篇真实文章，收获不止几个单词。</h1>
      <p>你完成了本篇雅思难度阅读与全部主旨、判断和定位题，记得把喜欢的表达用起来。</p>
      <div class="result-score"><strong>{{ correctTotal }}<small>/{{ article.questions.length }}</small></strong><span>答对题目</span></div>
      <div class="result-stats"><span><strong>{{ article.wordCount }}</strong>阅读词数</span><i></i><span><strong>+6</strong>学习分钟</span><i></i><span><strong>{{ article.questions.length }}</strong>综合理解题</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="restart"><RotateCcw :size="17" /> 再读一次</button><button class="primary-button" @click="emit('back')">返回今日计划 <ChevronRight :size="18" /></button></div>
    </section>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="wordMenu" ref="wordMenuElement" class="word-context-menu" role="menu" :style="{ left: `${wordMenu.x}px`, top: `${wordMenu.y}px` }" @click.stop @contextmenu.prevent>
          <span :title="wordMenu.word">{{ wordMenu.word }}</span>
          <button role="menuitem" :aria-label="wordMenu.saved ? `查看 ${wordMenu.word} 的释义` : `将 ${wordMenu.word} 加入生词本`" @click="saveSelectedWord">
            <BookmarkCheck v-if="wordMenu.saved" :size="16" /><Bookmark v-else :size="16" />
            {{ wordMenu.saved ? '已在生词本 · 查看释义' : '加入生词本' }}
          </button>
          <small>{{ wordMenu.saved ? '不会重复收藏或移除' : '查询释义并保存当前文章出处' }}</small>
        </div>
      </transition>
    </Teleport>
  </div>
</template>
