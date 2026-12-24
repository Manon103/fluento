<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Headphones,
  Info,
  PenLine,
  Play,
  RotateCcw,
  X,
} from 'lucide-vue-next'
import { ieltsModuleLabels, ieltsQuestions, type IeltsModule } from '../data/ielts'

const emit = defineEmits<{ back: []; complete: [extra?: boolean] }>()
const currentIndex = ref(0)
const selected = ref<number | null>(null)
const checked = ref(false)
const results = ref<boolean[]>([])
const finished = ref(false)

const question = computed(() => ieltsQuestions[currentIndex.value])
const correctTotal = computed(() => results.value.filter(Boolean).length)
const modules: { id: IeltsModule; icon: typeof Headphones }[] = [
  { id: 'listening', icon: Headphones },
  { id: 'reading', icon: BookOpen },
  { id: 'writing', icon: PenLine },
]

function moduleState(module: IeltsModule) {
  const indexes = ieltsQuestions.map((item, index) => item.module === module ? index : -1).filter(index => index >= 0)
  if (indexes.every(index => results.value[index] !== undefined)) return 'done'
  if (question.value.module === module) return 'active'
  return ''
}

function checkAnswer() {
  if (selected.value === null || checked.value) return
  checked.value = true
  results.value[currentIndex.value] = selected.value === question.value.answer
}

function nextQuestion() {
  window.speechSynthesis?.cancel()
  if (currentIndex.value === ieltsQuestions.length - 1) {
    finished.value = true
    emit('complete')
    return
  }
  currentIndex.value += 1
  selected.value = null
  checked.value = false
}

function playAudio() {
  if (!question.value.audioText || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(question.value.audioText)
  utterance.lang = 'en-GB'
  utterance.rate = 0.88
  window.speechSynthesis.speak(utterance)
}

function restart() {
  window.speechSynthesis?.cancel()
  currentIndex.value = 0
  selected.value = null
  checked.value = false
  results.value = []
  finished.value = false
}

onUnmounted(() => window.speechSynthesis?.cancel())
</script>

<template>
  <div class="exercise-view ielts-view">
    <div class="exercise-topline"><button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回学习首页</button><span class="ielts-label">IELTS PRACTICE</span></div>

    <template v-if="!finished">
      <header class="exercise-header">
        <div>
          <span class="exercise-kicker"><GraduationCap :size="16" /> FOCUSED TRAINING</span>
          <h1>雅思专项训练</h1>
          <p>一组练遍听力同义替换、阅读判断与学术写作表达。</p>
        </div>
        <div class="exercise-step"><strong>{{ String(currentIndex + 1).padStart(2, '0') }}</strong><span>/ {{ String(ieltsQuestions.length).padStart(2, '0') }}</span></div>
      </header>
      <div class="exercise-progress"><i :style="{ width: `${((currentIndex + 1) / ieltsQuestions.length) * 100}%` }"></i></div>
      <p class="ielts-notice"><Info :size="15" /> 原创模拟训练，用于熟悉题型与解题思路，不代表官方测评或分数预测。</p>

      <div class="ielts-layout">
        <main class="ielts-question-card">
          <div class="ielts-question-heading"><span>{{ question.eyebrow }}</span><strong>{{ currentIndex + 1 }} <small>/ {{ ieltsQuestions.length }}</small></strong></div>

          <section v-if="question.audioText" class="ielts-listening-prompt">
            <div><Headphones :size="21" /><span>听录音，选择与原意相符的答案</span></div>
            <button @click="playAudio"><Play :size="17" fill="currentColor" /> 播放录音</button>
          </section>
          <blockquote v-if="question.passage" class="ielts-passage">{{ question.passage }}</blockquote>

          <h2>{{ question.prompt }}</h2>
          <div class="option-list ielts-options">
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

          <div v-if="checked" class="question-explanation" :class="selected === question.answer ? 'success' : 'partial'">
            <strong>{{ selected === question.answer ? '回答正确' : '再看一下解题依据' }}</strong>
            <p>{{ question.explanation }}</p>
          </div>
          <footer class="question-actions">
            <button v-if="!checked" class="primary-button full" :disabled="selected === null" @click="checkAnswer">确认答案 <CheckCircle2 :size="17" /></button>
            <button v-else class="primary-button full" @click="nextQuestion">{{ currentIndex === ieltsQuestions.length - 1 ? '查看专项结果' : '下一题' }} <ArrowRight :size="17" /></button>
          </footer>
        </main>

        <aside class="ielts-modules">
          <span>本组训练</span>
          <div v-for="module in modules" :key="module.id" :class="moduleState(module.id)">
            <span><component :is="module.icon" :size="18" /></span>
            <p><strong>{{ ieltsModuleLabels[module.id] }}</strong><small>{{ ieltsQuestions.filter(item => item.module === module.id).length }} 道原创练习</small></p>
            <Check v-if="moduleState(module.id) === 'done'" :size="15" />
          </div>
          <p class="ielts-tip"><GraduationCap :size="17" /> 不追求题量，先读懂每个答案为什么成立。</p>
        </aside>
      </div>
    </template>

    <section v-else class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">IELTS PRACTICE COMPLETE</p>
      <h1>读懂出题方式，比记住答案更重要。</h1>
      <p>你完成了本组听力、阅读与写作专项训练，可以回看解析，再继续巩固。</p>
      <div class="result-score"><strong>{{ correctTotal }}<small>/{{ ieltsQuestions.length }}</small></strong><span>答对题目</span></div>
      <div class="result-stats"><span><strong>{{ ieltsQuestions.length }}</strong>专项练习</span><i></i><span><strong>+12</strong>学习分钟</span><i></i><span><strong>3</strong>核心题型</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="restart"><RotateCcw :size="17" /> 再练一次</button><button class="primary-button" @click="emit('back')">返回学习首页 <ChevronRight :size="18" /></button></div>
    </section>
  </div>
</template>
