<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  PenLine,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-vue-next'
import type { WritingTask } from '../data/lessons'
import { getDailyWritingTasks, getMoreWritingTasks, type DailyWritingResult } from '../services/tatoeba'
import { evaluateWriting, type WritingEvaluation } from '../services/writingFeedback'

const emit = defineEmits<{
  back: []
  complete: [extra?: boolean]
  practice: []
}>()
const tasks = ref<WritingTask[]>([])
const dailyDate = ref('')
const loading = ref(true)
const extraLoading = ref(false)
const extraRound = ref(0)
const isFallback = ref(false)
const loadMessage = ref('')
const currentIndex = ref(0)
const draft = ref('')
const checked = ref(false)
const showHint = ref(false)
const showAlternative = ref(false)
const finished = ref(false)
const results = ref<number[]>([])
const feedback = ref<WritingEvaluation | null>(null)
const checking = ref(false)
const saveLabel = ref('已自动保存')
const seenTaskIds = new Set<number>()
const creditedTaskIds = new Set<string>()
let disposed = false
let saveTimer = 0
let evaluationRequest = 0

const task = computed(() => tasks.value[currentIndex.value]!)
const wordCount = computed(() => draft.value.trim() ? draft.value.trim().split(/\s+/).length : 0)
const matchedPhrases = computed(() => feedback.value?.matchedPhrases || [])
const missedPhrases = computed(() => feedback.value?.missedPhrases || [])
const coverage = computed(() => feedback.value?.content || 0)
const score = computed(() => feedback.value?.overall || 0)
const averageScore = computed(() => results.value.length ? Math.round(results.value.reduce((sum, value) => sum + value, 0) / results.value.length) : 0)
const dailyLabel = computed(() => {
  const [, month, day] = dailyDate.value.split('-')
  return `${Number(month)}月${Number(day)}日`
})
const lessonLabel = computed(() => extraRound.value
  ? `自主加练 · 第 ${extraRound.value} 组 · ${tasks.value.length} 句`
  : `${dailyLabel.value} · 每日 ${tasks.value.length} 句`)
const issueSections = computed(() => [
  { label: '语法', issues: feedback.value?.grammarIssues || [] },
  { label: '拼写', issues: feedback.value?.spellingIssues || [] },
  { label: '表达自然度', issues: feedback.value?.styleIssues || [] },
].filter(section => section.issues.length))

watch(draft, value => {
  if (!task.value) return
  saveLabel.value = '正在保存…'
  localStorage.setItem(`fluento-writing-${task.value.id}`, value)
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => { saveLabel.value = '已自动保存' }, 350)
})

function loadDraft() {
  draft.value = localStorage.getItem(`fluento-writing-${task.value.id}`) || ''
}

function applyResult(result: DailyWritingResult) {
  currentIndex.value = 0
  creditedTaskIds.clear()
  tasks.value = result.tasks
  dailyDate.value = result.date
  isFallback.value = result.isFallback
  loadMessage.value = result.message || ''
  result.tasks.forEach(item => {
    if (item.source) seenTaskIds.add(item.source.sentenceId)
  })
  loadDraft()
}

async function checkWriting() {
  if (!draft.value.trim() || checked.value || checking.value) return
  checking.value = true
  const request = ++evaluationRequest
  const taskId = task.value.id
  const evaluation = await evaluateWriting(draft.value, task.value)
  if (disposed || request !== evaluationRequest || task.value.id !== taskId) return
  feedback.value = evaluation
  checked.value = true
  checking.value = false
  results.value[currentIndex.value] = evaluation.overall
  if (!creditedTaskIds.has(taskId)) {
    creditedTaskIds.add(taskId)
    emit('practice')
  }
}

function resetFeedback() {
  evaluationRequest += 1
  checked.value = false
  checking.value = false
  feedback.value = null
  showHint.value = false
  showAlternative.value = false
}

function matchDescription(phrase: string) {
  const match = feedback.value?.matches.find(item => item.expected === phrase)
  if (!match || match.kind === 'exact') return '原文要点已匹配'
  return match.kind === 'inflection'
    ? `已通过词形“${match.actual}”匹配`
    : `已通过同义表达“${match.actual}”匹配`
}

function nextTask() {
  if (currentIndex.value === tasks.value.length - 1) {
    finished.value = true
    emit('complete', extraRound.value > 0)
    return
  }
  currentIndex.value += 1
  loadDraft()
  resetFeedback()
}

function speak(text: string) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = 0.88
  window.speechSynthesis.speak(utterance)
}

function restart() {
  currentIndex.value = 0
  creditedTaskIds.clear()
  loadDraft()
  resetFeedback()
  finished.value = false
  results.value = []
}

async function loadMore() {
  if (loading.value || extraLoading.value) return
  extraLoading.value = true
  const result = await getMoreWritingTasks([...seenTaskIds])
  if (disposed) return
  applyResult(result)
  results.value = []
  finished.value = false
  extraRound.value += 1
  extraLoading.value = false
  resetFeedback()
}

onMounted(async () => {
  const result = await getDailyWritingTasks()
  if (disposed) return
  applyResult(result)
  loading.value = false
})

onUnmounted(() => {
  disposed = true
  window.clearTimeout(saveTimer)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div class="exercise-view writing-view">
    <div class="exercise-topline">
      <button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回今日计划</button>
      <button class="extra-button" :disabled="loading || extraLoading" title="从今日题库再取一组" @click="loadMore"><Plus :size="16" /> {{ extraLoading ? '正在选题…' : '自主加练' }}</button>
    </div>

    <section v-if="loading" class="daily-loading" role="status">
      <span class="loading-spinner"></span>
      <h1>正在准备今日中译英</h1>
      <p>从 Tatoeba 挑选六级以上生活与职场长难句…</p>
    </section>

    <template v-else-if="!finished">
      <header class="exercise-header">
        <div>
          <span class="exercise-kicker"><PenLine :size="16" /> CET-6+ WRITING</span>
          <h1>中译英写作</h1>
          <p>处理主从句与自然语序，不只是逐字替换。</p>
        </div>
        <div class="exercise-step"><strong>{{ String(currentIndex + 1).padStart(2, '0') }}</strong><span>/ {{ String(tasks.length).padStart(2, '0') }}</span></div>
      </header>
      <div class="exercise-progress"><i :style="{ width: `${((currentIndex + 1) / tasks.length) * 100}%` }"></i></div>
      <div class="daily-meta">
        <span><CalendarDays :size="15" /> {{ lessonLabel }}</span>
        <span v-if="!isFallback">内容来自 <a href="https://tatoeba.org" target="_blank" rel="noopener noreferrer">Tatoeba <ExternalLink :size="12" /></a></span>
        <span v-else>内置练习 · 等待重新连接</span>
      </div>
      <p v-if="loadMessage" class="daily-warning">{{ loadMessage }}</p>

      <div class="writing-layout">
        <main class="writing-workspace">
          <section class="translation-prompt">
            <span>{{ task.category || '生活表达' }} · 请把下面的中文翻译成英文</span>
            <h2>{{ task.chinese }}</h2>
          </section>

          <section class="writing-editor">
            <div class="editor-heading"><label for="writing-answer">你的英文表达</label><span>{{ saveLabel }}</span></div>
            <textarea
              id="writing-answer"
              v-model="draft"
              :disabled="checked"
              rows="6"
              placeholder="Write your English sentence here..."
              @keydown.ctrl.enter.prevent="checkWriting"
              @keydown.meta.enter.prevent="checkWriting"
            ></textarea>
            <div class="editor-footer"><span>{{ wordCount }} 个单词</span><button @click="showHint = !showHint"><Lightbulb :size="16" /> {{ showHint ? '收起写作提示' : '写作提示' }}</button></div>
            <p class="evaluation-privacy">提交后，当前英文草稿会发送至 LanguageTool 做语言检查；未匹配的关键词会查询 Datamuse 同义词。</p>
          </section>

          <div v-if="showHint" class="writing-hint"><Lightbulb :size="19" /><div><strong>可以这样组织句子</strong><p>{{ task.tip }}</p></div></div>

          <section v-if="checked && feedback" class="writing-feedback">
            <div class="evaluation-metrics" aria-label="翻译评分明细">
              <div><span>内容要点</span><strong>{{ feedback.content }}</strong><small>50%</small></div>
              <div><span>语法</span><strong>{{ feedback.grammar }}</strong><small>20%</small></div>
              <div><span>拼写</span><strong>{{ feedback.spelling }}</strong><small>15%</small></div>
              <div><span>表达自然度</span><strong>{{ feedback.naturalness }}</strong><small>15%</small></div>
            </div>
            <div class="writing-score">
              <div class="score-ring" :style="{ background: `conic-gradient(#238775 ${score}%, #e5eee9 0)` }"><div><strong>{{ score }}</strong><span>综合得分</span></div></div>
              <div><span class="feedback-label">本次表达反馈</span><h3>{{ coverage === 100 ? '关键信息都表达出来了！' : '再补充几个内容要点，意思会更完整。' }}</h3><p>同义词和常见词形变化均可匹配；综合分同时考虑语法、拼写和自然度。</p></div>
            </div>
            <div class="phrase-review">
              <span>表达要点</span>
              <div><span v-for="phrase in matchedPhrases" :key="phrase" class="phrase matched" :title="matchDescription(phrase)"><Check :size="13" />{{ phrase }}</span><span v-for="phrase in missedPhrases" :key="phrase" class="phrase missed">{{ phrase }}</span></div>
            </div>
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
            <p v-else class="language-clear">未检测到明显的语法、拼写或自然度问题，仍可对照参考表达检查语序与搭配。</p>
            <p class="evaluation-notice">{{ feedback.notice }}</p>
            <div class="sample-answer">
              <div><span><Sparkles :size="15" /> 参考表达</span><button aria-label="朗读参考表达" @click="speak(task.sample)"><Volume2 :size="17" /></button></div>
              <p>{{ task.sample }}</p>
              <template v-if="task.alternatives.length">
                <button class="alternative-toggle" @click="showAlternative = !showAlternative">{{ showAlternative ? '收起另一种表达' : '看看另一种表达' }} <ChevronRight :size="14" /></button>
                <p v-if="showAlternative" class="alternative">{{ task.alternatives[0] }}</p>
              </template>
            </div>
            <div class="sentence-source">
              <strong>来源与许可</strong>
              <template v-if="task.source">
                <p><a :href="task.source.sentenceUrl" target="_blank" rel="noopener noreferrer">Tatoeba 原句 #{{ task.source.sentenceId }} <ExternalLink :size="12" /></a><span v-if="task.source.sentenceOwner"> · 作者 {{ task.source.sentenceOwner }}</span></p>
                <p>文本许可：{{ task.source.sentenceLicense || '未标注' }} · 中文翻译 #{{ task.source.translationId }}<span v-if="task.source.translationOwner">（{{ task.source.translationOwner }}）</span></p>
              </template>
              <p v-else>Fluento 内置写作题</p>
            </div>
          </section>

          <footer class="exercise-actions writing-actions">
            <span v-if="!checked">完成后按 Ctrl + Enter 提交 · 每题提交即累计学习时长</span><button v-else class="secondary-button" @click="checked = false">继续修改</button>
            <button v-if="!checked" class="primary-button" :disabled="!draft.trim() || checking" @click="checkWriting">{{ checking ? '正在分析表达…' : '完成写作' }} <CheckCircle2 :size="18" /></button>
            <button v-else class="primary-button" @click="nextTask">{{ currentIndex === tasks.length - 1 ? '查看练习结果' : '下一句' }} <ArrowRight :size="18" /></button>
          </footer>
        </main>

        <aside class="writing-aside">
          <section class="writing-guide">
            <span class="guide-icon"><PenLine :size="20" /></span>
            <h3>写好这句话的小方法</h3>
            <ol><li><span>1</span><div><strong>先找主干</strong><p>确定“谁做什么”，不逐字翻译。</p></div></li><li><span>2</span><div><strong>再处理从句</strong><p>理清因果、让步、时间与修饰关系。</p></div></li><li><span>3</span><div><strong>最后检查</strong><p>留意时态、单复数和动词形式。</p></div></li></ol>
          </section>
          <section class="writing-reminder"><Lightbulb :size="18" /><p>参考表达不是唯一答案。能准确传达意思的句子，就是好句子。</p></section>
        </aside>
      </div>
    </template>

    <section v-else class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">WRITING COMPLETE</p>
      <h1>你写下的每一句，都在让表达更自由。</h1>
      <p>本组 {{ tasks.length }} 个六级+ 中译英练习已完成，草稿已保存在当前浏览器。</p>
      <div class="result-score"><strong>{{ averageScore }}</strong><span>平均综合得分</span></div>
      <div class="result-stats"><span><strong>{{ tasks.length }}</strong>完成句子</span><i></i><span><strong>+10</strong>学习分钟</span><i></i><span><strong>{{ tasks.length }}</strong>复杂句型</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="restart"><RotateCcw :size="17" /> 查看练习</button><button class="primary-button" @click="emit('back')">返回今日计划 <ChevronRight :size="18" /></button></div>
    </section>
  </div>
</template>
