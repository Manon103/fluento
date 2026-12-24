<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Headphones,
  Info,
  PenLine,
  Play,
  RotateCcw,
  X,
} from 'lucide-vue-next'
import { ieltsModuleLabels, type IeltsModule, type IeltsQuestion } from '../data/ielts'
import { getDailyIeltsQuestions } from '../services/ielts'
import { evaluateWriting, type WritingEvaluation } from '../services/writingFeedback'

const emit = defineEmits<{
  back: []
  complete: [extra?: boolean]
  practice: []
}>()
const questions = ref<IeltsQuestion[]>([])
const dailyDate = ref('')
const loading = ref(true)
const isFallback = ref(false)
const loadMessage = ref('')
const currentIndex = ref(0)
const selected = ref<number | null>(null)
const draft = ref('')
const checked = ref(false)
const results = ref<boolean[]>([])
const feedback = ref<WritingEvaluation | null>(null)
const checking = ref(false)
const finished = ref(false)
const audioPlaying = ref(false)
const audioError = ref('')
const audioNotice = ref('')
const creditedQuestionIds = new Set<string>()
let humanAudio: HTMLAudioElement | null = null
let activeUtterance: SpeechSynthesisUtterance | null = null
let disposed = false
let evaluationRequest = 0

const question = computed(() => questions.value[currentIndex.value]!)
const correctTotal = computed(() => results.value.filter(Boolean).length)
const isTranslation = computed(() => question.value.mode === 'translation')
const matchedPhrases = computed(() => feedback.value?.matchedPhrases || [])
const missedPhrases = computed(() => feedback.value?.missedPhrases || [])
const translationScore = computed(() => feedback.value?.overall || 0)
const canSubmit = computed(() => isTranslation.value ? Boolean(draft.value.trim()) : selected.value !== null)
const isCurrentCorrect = computed(() => results.value[currentIndex.value] === true)
const dailyLabel = computed(() => {
  const [, month, day] = dailyDate.value.split('-')
  return `${Number(month)}月${Number(day)}日`
})
const issueSections = computed(() => [
  { label: '语法', issues: feedback.value?.grammarIssues || [] },
  { label: '拼写', issues: feedback.value?.spellingIssues || [] },
  { label: '表达自然度', issues: feedback.value?.styleIssues || [] },
].filter(section => section.issues.length))
const modules: { id: IeltsModule; icon: typeof Headphones }[] = [
  { id: 'listening', icon: Headphones },
  { id: 'reading', icon: BookOpen },
  { id: 'writing', icon: PenLine },
]

function moduleState(module: IeltsModule) {
  const indexes = questions.value.map((item, index) => item.module === module ? index : -1).filter(index => index >= 0)
  if (indexes.every(index => results.value[index] !== undefined)) return 'done'
  if (question.value.module === module) return 'active'
  return ''
}

function stopAudio() {
  activeUtterance = null
  window.speechSynthesis?.cancel()
  const audio = humanAudio
  humanAudio = null
  audio?.pause()
  audioPlaying.value = false
}

function playSynthetic() {
  if (!('speechSynthesis' in window)) {
    audioError.value = '当前浏览器不支持合成语音，请使用最新版 Chrome 或 Edge。'
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(question.value.audioText)
  activeUtterance = utterance
  utterance.lang = 'en-GB'
  utterance.rate = 0.88
  utterance.onstart = () => {
    if (activeUtterance !== utterance) return
    audioPlaying.value = true
  }
  utterance.onend = () => {
    if (activeUtterance !== utterance) return
    activeUtterance = null
    audioPlaying.value = false
  }
  utterance.onerror = () => {
    if (activeUtterance !== utterance) return
    activeUtterance = null
    audioPlaying.value = false
    audioError.value = '语音暂时无法播放，请再试一次。'
  }
  window.speechSynthesis.speak(utterance)
}

async function playAudio() {
  if (!question.value.audioText) return
  stopAudio()
  audioError.value = ''
  audioNotice.value = ''
  if (!question.value.audioUrl) {
    playSynthetic()
    return
  }
  const audio = new Audio(question.value.audioUrl)
  humanAudio = audio
  audio.preload = 'auto'
  audio.onplay = () => {
    if (humanAudio === audio) audioPlaying.value = true
  }
  audio.onended = () => {
    if (humanAudio === audio) audioPlaying.value = false
  }
  const useSynthetic = () => {
    if (humanAudio !== audio) return
    humanAudio = null
    audioPlaying.value = false
    audioNotice.value = '真人录音暂时无法播放，已切换为合成语音。'
    playSynthetic()
  }
  audio.onerror = useSynthetic
  try {
    await audio.play()
  } catch {
    useSynthetic()
  }
}

async function checkAnswer() {
  if (!canSubmit.value || checked.value || checking.value) return
  const questionId = question.value.id
  if (isTranslation.value) {
    checking.value = true
    const request = ++evaluationRequest
    const evaluation = await evaluateWriting(draft.value, {
      sample: question.value.sampleAnswer || '',
      keyPhrases: question.value.keyPhrases || [],
    })
    if (disposed || request !== evaluationRequest || question.value.id !== questionId) return
    feedback.value = evaluation
    checking.value = false
    results.value[currentIndex.value] = evaluation.overall >= 60 && evaluation.content >= 50
  } else {
    results.value[currentIndex.value] = selected.value === question.value.answer
  }
  checked.value = true
  if (!creditedQuestionIds.has(questionId)) {
    creditedQuestionIds.add(questionId)
    emit('practice')
  }
}

function nextQuestion() {
  stopAudio()
  if (currentIndex.value === questions.value.length - 1) {
    finished.value = true
    emit('complete')
    return
  }
  currentIndex.value += 1
  evaluationRequest += 1
  selected.value = null
  draft.value = ''
  checked.value = false
  checking.value = false
  feedback.value = null
  audioError.value = ''
  audioNotice.value = ''
}

function restart() {
  stopAudio()
  currentIndex.value = 0
  creditedQuestionIds.clear()
  evaluationRequest += 1
  selected.value = null
  draft.value = ''
  checked.value = false
  checking.value = false
  feedback.value = null
  results.value = []
  finished.value = false
  audioError.value = ''
  audioNotice.value = ''
}

onMounted(async () => {
  const result = await getDailyIeltsQuestions()
  if (disposed) return
  questions.value = result.questions
  dailyDate.value = result.date
  isFallback.value = result.isFallback
  loadMessage.value = result.message || ''
  loading.value = false
})

onUnmounted(() => {
  disposed = true
  stopAudio()
})
</script>

<template>
  <div class="exercise-view ielts-view">
    <div class="exercise-topline"><button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回学习首页</button><span class="ielts-label">IELTS PRACTICE</span></div>

    <section v-if="loading" class="daily-loading" role="status">
      <span class="loading-spinner"></span>
      <h1>正在准备今日雅思专项</h1>
      <p>从 Tatoeba 和 Longreads 更新免费听力、阅读与写作语料…</p>
    </section>

    <template v-else-if="!finished">
      <header class="exercise-header">
        <div>
          <span class="exercise-kicker"><GraduationCap :size="16" /> DAILY FOCUSED TRAINING</span>
          <h1>雅思专项训练</h1>
          <p>每天一组听力理解、阅读原文与中译英表达训练。</p>
        </div>
        <div class="exercise-step"><strong>{{ String(currentIndex + 1).padStart(2, '0') }}</strong><span>/ {{ String(questions.length).padStart(2, '0') }}</span></div>
      </header>
      <div class="exercise-progress"><i :style="{ width: `${((currentIndex + 1) / questions.length) * 100}%` }"></i></div>
      <div class="daily-meta">
        <span><CalendarDays :size="15" /> {{ dailyLabel }} · 每日 {{ questions.length }} 题</span>
        <span>{{ isFallback ? '在线语料 + 内置回退' : '今日内容来自 Tatoeba 与 Longreads' }}</span>
      </div>
      <p v-if="loadMessage" class="daily-warning">{{ loadMessage }}</p>
      <p class="ielts-notice"><Info :size="15" /> 免费公开语料生成的模拟训练，用于熟悉题型与解题思路，不是官方真题或分数预测。</p>

      <div class="ielts-layout">
        <main class="ielts-question-card">
          <div class="ielts-question-heading"><span>{{ question.eyebrow }}</span><strong>{{ currentIndex + 1 }} <small>/ {{ questions.length }}</small></strong></div>

          <section v-if="question.audioText" class="ielts-listening-prompt">
            <div><Headphones :size="21" /><span>{{ question.audioUrl ? 'Tatoeba 真人录音，无法播放时自动使用合成语音' : '浏览器合成语音' }}</span></div>
            <button @click="playAudio"><Play :size="17" fill="currentColor" /> {{ audioPlaying ? '重新播放' : '播放录音' }}</button>
          </section>
          <p v-if="audioNotice" class="audio-notice">{{ audioNotice }}</p>
          <p v-if="audioError" class="inline-error">{{ audioError }}</p>
          <blockquote v-if="question.passage" class="ielts-passage">{{ question.passage }}</blockquote>

          <h2>{{ question.prompt }}</h2>
          <p v-if="isTranslation" class="ielts-writing-hint">支持同义表达与词形变化；提交后，当前英文草稿会发送至 LanguageTool 做语言检查，未匹配关键词会查询 Datamuse。</p>
          <textarea
            v-if="isTranslation"
            v-model="draft"
            class="ielts-translation-input"
            :disabled="checked"
            rows="5"
            aria-label="雅思中译英答案"
            placeholder="Write your English sentence here..."
            @keydown.ctrl.enter.prevent="checkAnswer"
            @keydown.meta.enter.prevent="checkAnswer"
          ></textarea>
          <div v-else class="option-list ielts-options">
            <button
              v-for="(option, index) in question.options"
              :key="option"
              class="answer-option"
              :class="{ selected: selected === index, correct: checked && index === question.answer, wrong: checked && selected === index && index !== question.answer }"
              :disabled="checked"
              @click="selected = index"
            >
              <span class="option-letter">{{ ['A', 'B', 'C', 'D'][index] }}</span>
              <span>{{ option }}</span>
              <Check v-if="checked && index === question.answer" :size="17" />
              <X v-if="checked && selected === index && index !== question.answer" :size="17" />
            </button>
          </div>

          <div v-if="checked && (!isTranslation || feedback)" class="question-explanation" :class="isCurrentCorrect ? 'success' : 'partial'">
            <strong>{{ isTranslation ? `综合得分 ${translationScore} · 内容要点 ${feedback?.content || 0}` : isCurrentCorrect ? '回答正确' : '再看一下解题依据' }}</strong>
            <p>{{ question.explanation }}</p>
            <div v-if="isTranslation && feedback" class="ielts-writing-review">
              <div class="evaluation-metrics compact" aria-label="翻译评分明细">
                <div><span>内容要点</span><strong>{{ feedback.content }}</strong><small>50%</small></div>
                <div><span>语法</span><strong>{{ feedback.grammar }}</strong><small>20%</small></div>
                <div><span>拼写</span><strong>{{ feedback.spelling }}</strong><small>15%</small></div>
                <div><span>自然度</span><strong>{{ feedback.naturalness }}</strong><small>15%</small></div>
              </div>
              <div><span v-for="phrase in matchedPhrases" :key="phrase" class="phrase matched"><Check :size="13" />{{ phrase }}</span><span v-for="phrase in missedPhrases" :key="phrase" class="phrase missed">{{ phrase }}</span></div>
              <div v-if="issueSections.length" class="language-feedback">
                <section v-for="section in issueSections" :key="section.label">
                  <strong>{{ section.label }}反馈</strong>
                  <div v-for="(issue, index) in section.issues" :key="`${section.label}-${index}`" class="language-issue">
                    <span v-if="issue.context">{{ issue.context }}</span>
                    <p>{{ issue.message }}</p>
                    <small v-if="issue.suggestion">建议：{{ issue.suggestion }}</small>
                  </div>
                </section>
              </div>
              <p v-else class="language-clear">未检测到明显的语法、拼写或自然度问题。</p>
              <p class="evaluation-notice">{{ feedback.notice }}</p>
              <p><strong>参考表达</strong>{{ question.sampleAnswer }}</p>
              <small>写作达标需综合分至少 60 且内容要点至少 50；反馈仅供学习参考。</small>
            </div>
            <div v-if="question.source" class="sentence-source"><a :href="question.source.url" target="_blank" rel="noopener noreferrer">{{ question.source.label }} <ExternalLink :size="12" /></a></div>
          </div>
          <footer class="question-actions">
            <button v-if="!checked" class="primary-button full" :disabled="!canSubmit || checking" @click="checkAnswer">{{ checking ? '正在分析表达…' : isTranslation ? '检查表达' : '确认答案' }} <CheckCircle2 :size="17" /></button>
            <button v-else class="primary-button full" @click="nextQuestion">{{ currentIndex === questions.length - 1 ? '查看专项结果' : '下一题' }} <ArrowRight :size="17" /></button>
          </footer>
        </main>

        <aside class="ielts-modules">
          <span>今日训练</span>
          <div v-for="module in modules" :key="module.id" :class="moduleState(module.id)">
            <span><component :is="module.icon" :size="18" /></span>
            <p><strong>{{ ieltsModuleLabels[module.id] }}</strong><small>{{ questions.filter(item => item.module === module.id).length }} 道每日练习</small></p>
            <Check v-if="moduleState(module.id) === 'done'" :size="15" />
          </div>
          <p class="ielts-tip"><GraduationCap :size="17" /> 题库按本地日期更新，同一天重复进入会沿用已缓存的语料。</p>
        </aside>
      </div>
    </template>

    <section v-else class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">IELTS PRACTICE COMPLETE</p>
      <h1>读懂出题方式，比记住答案更重要。</h1>
      <p>你完成了今日听力、阅读与写作专项训练，明天进入会按日期重新获取免费公开语料。</p>
      <div class="result-score"><strong>{{ correctTotal }}<small>/{{ questions.length }}</small></strong><span>答对或写作达标</span></div>
      <div class="result-stats"><span><strong>{{ questions.length }}</strong>专项练习</span><i></i><span><strong>+12</strong>学习分钟</span><i></i><span><strong>3</strong>核心技能</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="restart"><RotateCcw :size="17" /> 再练一次</button><button class="primary-button" @click="emit('back')">返回学习首页 <ChevronRight :size="18" /></button></div>
    </section>
  </div>
</template>
