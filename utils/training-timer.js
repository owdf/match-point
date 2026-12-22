import { computed, ref } from 'vue'
import { calcStageDeviation, getSortedMarkers } from './report.js'
import { clone, createId } from './training-data.js'
import { formatDuration, getFormattedDate, minutesToSeconds } from './time.js'
import { getCurrentTraining, saveCurrentTraining } from './storage.js'

function usedMs(item) {
  return Math.max(0, Math.floor(Number(item?.usedMilliseconds) || (Number(item?.usedSeconds) || 0) * 1000))
}

function fromTemplate(template, saved) {
  const stages = template.stages.map((stage, index) => {
    const previous = saved?.stages.find(item => item.id === stage.id) || saved?.stages[index]
    return { ...stage, plannedSeconds: minutesToSeconds(stage.minutes), usedMilliseconds: usedMs(previous) }
  })
  return {
    id: createId('record'),
    startedAt: '', endedAt: '', notes: '', nextPlan: '', report: '', reportImagePath: '',
    totalScore: 0, level: '', markers: [],
    checklist: clone(template.checklist || []).map(item => ({ ...item, checked: false })),
    scores: clone(template.scoreItems || []).map(item => ({ ...item, score: 0, reasons: item.reasons || [] })),
    ...saved,
    templateId: template.id,
    templateName: template.name,
    totalSeconds: minutesToSeconds(template.totalMinutes),
    targetSeconds: minutesToSeconds(template.targetMinutes),
    stages
  }
}

// 每个可见页面独占一只计时器。在隐藏时交出草稿，恢复时只补算上一次保存后的间隔。
export function useTrainingTimer(onTarget) {
  const training = ref(null)
  const currentStageIndex = computed(() => training.value?.currentStageIndex || 0)
  const currentStage = computed(() => training.value?.stages[currentStageIndex.value] || { name: '', minutes: 0 })
  const elapsedMilliseconds = computed(() => training.value?.usedMilliseconds || 0)
  const totalMs = computed(() => (training.value?.totalSeconds || 0) * 1000)
  const stagePlan = computed(() => minutesToSeconds(currentStage.value.minutes) * 1000)
  const currentStageUsedMilliseconds = computed(() => currentStage.value.usedMilliseconds || 0)
  const running = computed(() => Boolean(training.value?.running))
  const started = computed(() => Boolean(training.value?.started))
  const isOvertime = computed(() => elapsedMilliseconds.value > totalMs.value)
  const targetReached = computed(() => Boolean(training.value?.targetSeconds && elapsedMilliseconds.value >= training.value.targetSeconds * 1000))
  const sortedMarkers = computed(() => getSortedMarkers(training.value?.markers))
  const progress = (used, plan) => plan ? Math.min(100, Math.round(used / plan * 100)) : 0
  let interval, baseAt, baseTotal, baseStage
  let active = false
  let lastSaved = 0

  function rebase(now) {
    baseAt = now
    baseTotal = elapsedMilliseconds.value
    baseStage = currentStageUsedMilliseconds.value
  }

  function sync(now) {
    if (!active || !running.value) return
    const delta = Math.max(0, now - baseAt)
    const reached = targetReached.value
    training.value.usedMilliseconds = baseTotal + delta
    currentStage.value.usedMilliseconds = baseStage + delta
    if (!reached && targetReached.value) onTarget?.()
  }

  function save(now) {
    if (!active) return
    const data = training.value
    const savedAt = new Date(now).toISOString()
    const stages = data.stages.map(stage => ({
      ...stage,
      plannedSeconds: stage.plannedSeconds || minutesToSeconds(stage.minutes),
      usedSeconds: Math.floor(stage.usedMilliseconds / 1000)
    }))
    saveCurrentTraining({
      ...data, stages, markers: sortedMarkers.value,
      startedAt: data.startedAt || savedAt,
      usedSeconds: Math.floor(data.usedMilliseconds / 1000),
      isOvertime: isOvertime.value,
      stageDeviations: calcStageDeviation(stages),
      createdAt: data.endedAt || data.createdAt || savedAt,
      displayDate: getFormattedDate(data.endedAt || data.createdAt || savedAt),
      lastSavedAt: savedAt
    })
    lastSaved = now
  }

  function run(now) {
    rebase(now)
    clearInterval(interval)
    interval = setInterval(() => {
      if (!active || !running.value) return
      const tick = Date.now()
      sync(tick)
      if (tick - lastSaved >= 1000) save(tick)
    }, 37)
  }

  function restore(template) {
    clearInterval(interval)
    const current = getCurrentTraining()
    const saved = current && !current.endedAt && (!template || current.templateId === template.id) ? current : null
    const data = template ? fromTemplate(template, saved) : saved
    active = Boolean(data)
    training.value = data
    if (!data) return false
    const now = Date.now()
    data.currentStageIndex = Math.min(Math.max(0, Math.floor(Number(data.currentStageIndex) || 0)), Math.max(0, data.stages.length - 1))
    data.usedMilliseconds = usedMs(data)
    for (const stage of data.stages) stage.usedMilliseconds = usedMs(stage)
    data.running = Boolean(data.running)
    data.started = data.started ?? Boolean(data.startedAt || data.usedMilliseconds || data.running)
    lastSaved = Date.parse(data.lastSavedAt || data.createdAt || data.startedAt || '') || 0
    if (data.running) {
      const away = lastSaved ? Math.max(0, now - lastSaved) : 0
      data.usedMilliseconds += away
      if (data.stages.length) data.stages[data.currentStageIndex].usedMilliseconds += away
      run(now)
    }
    return Boolean(saved)
  }

  function toggleTimer() {
    if (!active) return
    const data = training.value
    const now = Date.now()
    if (data.running) {
      sync(now)
      data.running = false
      clearInterval(interval)
    } else {
      if (!data.started) data.startedAt = new Date(now).toISOString()
      data.started = data.running = true
      run(now)
    }
    save(now)
  }

  function shiftStage(step) {
    const next = currentStageIndex.value + step
    if (!active || next < 0 || next >= training.value.stages.length) return
    const now = Date.now()
    sync(now)
    training.value.currentStageIndex = next
    rebase(now)
    if (started.value || sortedMarkers.value.length) save(now)
  }

  function addMarker(type) {
    if (!active) return
    const now = Date.now()
    sync(now)
    const timeSeconds = Math.floor(elapsedMilliseconds.value / 1000)
    const marker = {
      id: `marker_${now}_${Math.random().toString(16).slice(2, 8)}`,
      timeMilliseconds: elapsedMilliseconds.value, timeSeconds, timeText: formatDuration(timeSeconds),
      stageName: currentStage.value.name, type, note: '', createdAt: new Date(now).toISOString()
    }
    training.value.markers.push(marker)
    save(now)
    return marker
  }

  function editMarker(id, type, note) {
    if (!active) return false
    const marker = training.value.markers.find(item => item.id === id)
    if (!marker) return false
    const now = Date.now()
    sync(now)
    Object.assign(marker, { type, note: String(note || '').trim() })
    save(now)
    return true
  }

  function suspend(action) {
    if (!active) return
    const now = Date.now()
    sync(now)
    clearInterval(interval)
    if (action === 'finish') {
      training.value.running = false
      training.value.endedAt = new Date(now).toISOString()
    }
    if (action || started.value || sortedMarkers.value.length) save(now)
    active = false
  }

  return {
    training, currentStage, currentStageIndex, currentStageUsedMilliseconds, elapsedMilliseconds,
    running, targetReached, isOvertime, sortedMarkers, toggleTimer, shiftStage, addMarker, editMarker, restore, suspend,
    totalRemainingMilliseconds: computed(() => Math.max(0, totalMs.value - elapsedMilliseconds.value)),
    stageRemainingMilliseconds: computed(() => Math.max(0, stagePlan.value - currentStageUsedMilliseconds.value)),
    totalProgress: computed(() => progress(elapsedMilliseconds.value, totalMs.value)),
    currentStageProgress: computed(() => progress(currentStageUsedMilliseconds.value, stagePlan.value)),
    statusText: computed(() => isOvertime.value ? '已超时' : running.value ? '训练中' : started.value ? '已暂停' : '未开始'),
    primaryButtonText: computed(() => running.value ? '暂停' : started.value ? '继续' : '开始')
  }
}
