<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Headphones,
  Lightbulb,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
} from 'lucide-vue-next'
import type { ListeningSentence } from '../data/lessons'
import { getDailyListeningSentences, getMoreListeningSentences } from '../services/tatoeba'

const emit = defineEmits<{
  back: []
  complete: [extra?: boolean]
  practice: []
}>()

const sentences = ref<ListeningSentence[]>([])
const dailyDate = ref('')
const loading = ref(true)
const extraLoading = ref(false)
const extraRound = ref(0)
const isFallback = ref(false)
const loadMessage = ref('')
const currentIndex = ref(0)
const answer = ref('')
const checked = ref(false)
const showHint = ref(false)
const isPlaying = ref(false)
const playbackRate = ref(1)
const audioError = ref('')
const audioNotice = ref('')
const audioUnavailable = ref(false)
const finished = ref(false)
const results = ref<number[]>([])
let humanAudio: HTMLAudioElement | null = null
let activeUtterance: SpeechSynthesisUtterance | null = null
let disposed = false
const seenSentenceIds = new Set<number>()
const creditedSentenceKeys = new Set<string>()

const sentence = computed(() => sentences.value[currentIndex.value]!)
const targetWords = computed(() => sentence.value.text.split(/\s+/))
const userWords = computed(() => normalize(answer.value).split(' ').filter(Boolean))
const correctCount = computed(() => targetWords.value.reduce((total, word, index) => {
  return total + (normalize(word) === userWords.value[index] ? 1 : 0)
}, 0))
const score = computed(() => Math.round((correctCount.value / targetWords.value.length) * 100))
const isPerfect = computed(() => score.value === 100)
const totalScore = computed(() => results.value.length
  ? Math.round(results.value.reduce((sum, value) => sum + value, 0) / results.value.length)
  : 0)
const usesHumanAudio = computed(() => Boolean(sentence.value.audioUrl) && !audioUnavailable.value)
const dailyLabel = computed(() => {
  const [, month, day] = dailyDate.value.split('-')
  return `${Number(month)}月${Number(day)}日`
})
const lessonLabel = computed(() => extraRound.value
  ? `自主加练 · 第 ${extraRound.value} 组 · ${sentences.value.length} 句`
  : `${dailyLabel.value} · 每日 ${sentences.value.length} 句`)

function normalize(value: string) {
  return value.toLowerCase().replace(/[.,!?;:"'’]/g, '').replace(/\s+/g, ' ').trim()
}

function stopPlayback() {
  activeUtterance = null
  window.speechSynthesis?.cancel()
  const audio = humanAudio
  humanAudio = null
  audio?.pause()
  isPlaying.value = false
}

function playSynthetic() {
  if (!('speechSynthesis' in window)) {
    isPlaying.value = false
    audioError.value = '当前浏览器不支持合成语音，请使用最新版 Chrome 或 Edge。'
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(sentence.value.text)
  activeUtterance = utterance
  const voices = window.speechSynthesis.getVoices()
  utterance.voice = voices.find(voice => voice.lang.startsWith('en-US')) || voices.find(voice => voice.lang.startsWith('en')) || null
  utterance.lang = 'en-US'
  utterance.rate = playbackRate.value
  utterance.onstart = () => {
    if (activeUtterance !== utterance) return
    isPlaying.value = true
    audioError.value = ''
  }
  utterance.onend = () => {
    if (activeUtterance !== utterance) return
    activeUtterance = null
    isPlaying.value = false
  }
  utterance.onerror = () => {
    if (activeUtterance !== utterance) return
    activeUtterance = null
    isPlaying.value = false
    audioError.value = '合成语音暂时无法播放，请再试一次。'
  }
  window.speechSynthesis.speak(utterance)
}

function fallbackToSynthetic(audio: HTMLAudioElement) {
  if (humanAudio !== audio) return
  humanAudio = null
  isPlaying.value = false
  audioUnavailable.value = true
  audioNotice.value = '真人录音暂时无法播放，已自动切换为合成语音。'
  playSynthetic()
}

async function playHuman(url: string) {
  const audio = new Audio()
  humanAudio = audio
  audio.preload = 'auto'
  audio.playbackRate = playbackRate.value
  audio.onplay = () => {
    if (humanAudio !== audio) return
    isPlaying.value = true
    audioError.value = ''
  }
  audio.onended = () => {
    if (humanAudio !== audio) return
    isPlaying.value = false
  }
  audio.onerror = () => fallbackToSynthetic(audio)
  audio.src = url
  try {
    await audio.play()
  } catch {
    fallbackToSynthetic(audio)
  }
}

function speak(replay = false) {
  if (isPlaying.value && !replay) {
    stopPlayback()
    return
  }
  stopPlayback()
  audioError.value = ''
  audioNotice.value = ''
  if (sentence.value.audioUrl && !audioUnavailable.value) {
    void playHuman(sentence.value.audioUrl)
  } else {
    playSynthetic()
  }
}

function updatePlaybackRate() {
  if (humanAudio) {
    humanAudio.playbackRate = playbackRate.value
  } else {
    stopPlayback()
  }
}

function checkAnswer() {
  if (!answer.value.trim() || checked.value) return
  checked.value = true
  results.value[currentIndex.value] = score.value
  const sentence = sentences.value[currentIndex.value]
  const key = sentence.source ? `tatoeba-${sentence.source.sentenceId}` : `${extraRound.value}-${currentIndex.value}-${sentence.text}`
  if (!creditedSentenceKeys.has(key)) {
    creditedSentenceKeys.add(key)
    emit('practice')
  }
}

function resetExerciseState() {
  answer.value = ''
  checked.value = false
  showHint.value = false
  audioError.value = ''
  audioNotice.value = ''
  audioUnavailable.value = false
}

function retry() {
  stopPlayback()
  resetExerciseState()
}

function next() {
  stopPlayback()
  if (currentIndex.value === sentences.value.length - 1) {
    finished.value = true
    emit('complete', extraRound.value > 0)
    return
  }
  currentIndex.value += 1
  resetExerciseState()
}

function previous() {
  if (currentIndex.value === 0) return
  stopPlayback()
  currentIndex.value -= 1
  resetExerciseState()
}

function restart() {
  stopPlayback()
  currentIndex.value = 0
  creditedSentenceKeys.clear()
  finished.value = false
  results.value = []
  resetExerciseState()
}

async function loadMore() {
  if (extraLoading.value || loading.value) return
  stopPlayback()
  extraLoading.value = true
  const result = await getMoreListeningSentences([...seenSentenceIds])
  if (disposed) return
  sentences.value = result.sentences
  dailyDate.value = result.date
  isFallback.value = result.isFallback
  loadMessage.value = result.message || ''
  result.sentences.forEach(item => {
    if (item.source) seenSentenceIds.add(item.source.sentenceId)
  })
  currentIndex.value = 0
  creditedSentenceKeys.clear()
  results.value = []
  finished.value = false
  extraRound.value += 1
  extraLoading.value = false
  resetExerciseState()
}

onMounted(async () => {
  const result = await getDailyListeningSentences()
  if (disposed) return
  sentences.value = result.sentences
  dailyDate.value = result.date
  isFallback.value = result.isFallback
  loadMessage.value = result.message || ''
  result.sentences.forEach(item => {
    if (item.source) seenSentenceIds.add(item.source.sentenceId)
  })
  loading.value = false
})

onUnmounted(() => {
  disposed = true
  stopPlayback()
})
</script>

<template>
  <div class="exercise-view listening-view">
    <div class="exercise-topline">
      <button class="back-link" @click="emit('back')"><ArrowLeft :size="17" /> 返回今日计划</button>
      <button class="extra-button" :disabled="loading || extraLoading" title="从今日题库再取一组" @click="loadMore"><Plus :size="16" /> {{ extraLoading ? '正在选题…' : '自主加练' }}</button>
    </div>

    <section v-if="loading" class="daily-loading" role="status">
      <span class="loading-spinner"></span>
      <h1>正在准备今日听写</h1>
      <p>从 Tatoeba 挑选 6 个带中文翻译的英文句子…</p>
    </section>

    <div v-else-if="!finished" class="exercise-shell">
      <header class="exercise-header">
        <div>
          <span class="exercise-kicker"><Headphones :size="16" /> LISTENING PRACTICE</span>
          <h1>听力听写</h1>
          <p>六级以上生活与职场长难句，捕捉复杂表达里的每个单词。</p>
        </div>
        <div class="exercise-step"><strong>{{ String(currentIndex + 1).padStart(2, '0') }}</strong><span>/ {{ String(sentences.length).padStart(2, '0') }}</span></div>
      </header>

      <div class="exercise-progress"><i :style="{ width: `${((currentIndex + 1) / sentences.length) * 100}%` }"></i></div>
      <div class="daily-meta">
        <span><CalendarDays :size="15" /> {{ lessonLabel }}</span>
        <span v-if="!isFallback">内容来自 <a href="https://tatoeba.org" target="_blank" rel="noopener noreferrer">Tatoeba <ExternalLink :size="12" /></a></span>
        <span v-else>内置练习 · 等待重新连接</span>
      </div>
      <p v-if="loadMessage" class="daily-warning">{{ loadMessage }}</p>

      <section class="audio-card" :class="{ playing: isPlaying }">
        <div class="audio-topline"><span>CET-6+ · LIFE & WORK</span><span class="audio-mode" :class="{ human: usesHumanAudio }">{{ usesHumanAudio ? '真人录音' : '合成语音' }}</span></div>
        <div class="audio-main">
          <button class="audio-play" :aria-label="isPlaying ? '暂停播放' : '播放句子'" @click="speak()">
            <Pause v-if="isPlaying" :size="28" fill="currentColor" />
            <Play v-else :size="28" fill="currentColor" />
          </button>
          <div class="waveform" aria-hidden="true">
            <i v-for="index in 42" :key="index" :style="{ height: `${9 + ((index * 17) % 31)}px`, animationDelay: `${index * -0.045}s` }"></i>
          </div>
          <button class="audio-replay" aria-label="重新播放" title="重新播放" @click="speak(true)"><RotateCcw :size="19" /></button>
        </div>
        <div class="audio-footer">
          <span><Volume2 :size="15" /> {{ isPlaying ? `正在播放${usesHumanAudio ? '真人录音' : '合成语音'}…` : '点击播放，开始听写' }}</span>
          <label>语速
            <select v-model.number="playbackRate" aria-label="播放语速" @change="updatePlaybackRate">
              <option :value="0.75">0.75×</option>
              <option :value="1">1.0×</option>
              <option :value="1.25">1.25×</option>
            </select>
          </label>
        </div>
      </section>
      <p v-if="audioNotice" class="audio-notice">{{ audioNotice }}</p>
      <p v-if="audioError" class="inline-error">{{ audioError }}</p>

      <section class="dictation-section">
        <div class="prompt-line"><label for="dictation-answer">写下你听到的句子</label><span>不必在意大小写和标点</span></div>
        <textarea
          id="dictation-answer"
          v-model="answer"
          :disabled="checked"
          rows="3"
          placeholder="Type what you hear..."
          @keydown.ctrl.enter.prevent="checkAnswer"
          @keydown.meta.enter.prevent="checkAnswer"
        ></textarea>
        <div class="answer-tools">
          <button class="hint-button" @click="showHint = !showHint"><Lightbulb :size="16" /> {{ showHint ? '收起提示' : '需要一点提示？' }}</button>
          <span>Ctrl + Enter 提交</span>
        </div>
        <div v-if="showHint" class="hint-box">
          <Lightbulb :size="18" />
          <div><strong>中文释义</strong><p>{{ sentence.translation }}</p><small>开头：{{ targetWords.slice(0, 3).join(' ') }} ...</small></div>
        </div>
      </section>

      <section v-if="checked" class="answer-feedback" :class="isPerfect ? 'success' : 'partial'">
        <div class="feedback-title">
          <span class="feedback-icon"><Check v-if="isPerfect" :size="20" /><RotateCcw v-else :size="20" /></span>
          <div><h3>{{ isPerfect ? '完全正确，听得真准！' : `答对 ${correctCount} / ${targetWords.length} 个单词` }}</h3><p>{{ isPerfect ? '这句话已经掌握了，继续保持。' : '绿色是写对的词，再对照原句听一遍吧。' }}</p></div>
          <strong>{{ score }}<small>分</small></strong>
        </div>
        <div class="corrected-sentence">
          <span v-for="(word, index) in targetWords" :key="index" :class="normalize(word) === userWords[index] ? 'word-correct' : 'word-wrong'">{{ word }}</span>
        </div>
        <p class="sentence-translation">{{ sentence.translation }}</p>
        <div v-if="sentence.note" class="language-note"><strong>表达积累</strong><span>{{ sentence.note }}</span></div>
        <div class="sentence-source">
          <strong>来源与许可</strong>
          <template v-if="sentence.source">
            <p><a :href="sentence.source.sentenceUrl" target="_blank" rel="noopener noreferrer">Tatoeba 原句 #{{ sentence.source.sentenceId }} <ExternalLink :size="12" /></a><span v-if="sentence.source.sentenceOwner"> · 作者 {{ sentence.source.sentenceOwner }}</span></p>
            <p>文本许可：{{ sentence.source.sentenceLicense || '未标注' }} · 中文翻译 #{{ sentence.source.translationId }}<span v-if="sentence.source.translationOwner">（{{ sentence.source.translationOwner }}）</span></p>
            <p v-if="sentence.source.audioAuthor">录音：{{ sentence.source.audioAuthor }} · {{ sentence.source.audioLicense || '许可未标注' }} <a v-if="sentence.source.audioAttributionUrl" :href="sentence.source.audioAttributionUrl" target="_blank" rel="noopener noreferrer">署名信息 <ExternalLink :size="12" /></a></p>
            <p>本次发音：{{ usesHumanAudio ? 'Tatoeba 真人录音' : '浏览器合成语音' }}</p>
          </template>
          <p v-else>Fluento 内置练习句 · 本次使用浏览器合成语音</p>
        </div>
      </section>

      <footer class="exercise-actions">
        <button class="secondary-button" :disabled="currentIndex === 0" @click="previous"><ArrowLeft :size="17" /> 上一句</button>
        <button v-if="!checked" class="primary-button" :disabled="!answer.trim()" @click="checkAnswer">检查答案 <CheckCircle2 :size="18" /></button>
        <template v-else>
          <button v-if="!isPerfect" class="secondary-button" @click="retry"><RotateCcw :size="17" /> 再试一次</button>
          <button class="primary-button" @click="next">{{ currentIndex === sentences.length - 1 ? '查看练习结果' : '下一句' }} <ArrowRight :size="18" /></button>
        </template>
      </footer>
    </div>

    <section v-else class="completion-card">
      <div class="completion-mark"><Check :size="38" /></div>
      <p class="eyebrow">LISTENING COMPLETE</p>
      <h1>今天的英语耳朵，又灵敏了一点。</h1>
      <p>你完成了 {{ sentences.length }} 句听写训练，坚持本身就是一种进步。</p>
      <div class="result-score"><strong>{{ totalScore }}</strong><span>平均得分</span></div>
      <div class="result-stats"><span><strong>{{ sentences.length }}</strong>完成句子</span><i></i><span><strong>+8</strong>学习分钟</span><i></i><span><strong>{{ sentences.length }}</strong>实用表达</span></div>
      <div class="completion-actions"><button class="secondary-button" @click="restart"><RotateCcw :size="17" /> 再练一次</button><button class="primary-button" @click="emit('back')">返回今日计划 <ChevronRight :size="18" /></button></div>
    </section>
  </div>
</template>
