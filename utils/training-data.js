import { calcStageDeviation, getScoreLevel } from './report.js'
import { formatDuration } from './time.js'

export function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
}

export function clone(data) {
  return JSON.parse(JSON.stringify(data))
}

const checklistTexts = [
  ['训练前', '设备是否通电'],
  ['训练前', '程序是否能正常运行'],
  ['训练前', '演示材料是否准备'],
  ['训练前', 'PPT或讲解材料是否打开'],
  ['训练前', '摄像头、传感器、电机等关键模块是否检查'],
  ['训练前', '是否准备备用方案'],
  ['训练中', '是否说明项目背景'],
  ['训练中', '是否说明系统架构'],
  ['训练中', '是否说明核心功能'],
  ['训练中', '是否完成实物或系统演示'],
  ['训练中', '是否说明项目亮点'],
  ['训练中', '是否控制在目标时间内'],
  ['训练后', '是否记录超时原因'],
  ['训练后', '是否记录设备问题'],
  ['训练后', '是否记录表达问题'],
  ['训练后', '是否记录演示卡顿问题'],
  ['训练后', '是否总结下次改进方向']
]

const defaultScoreItems = [
  ['时间控制', 20],
  ['技术说明', 20],
  ['系统演示', 20],
  ['操作规范', 15],
  ['表达流畅度', 10],
  ['现场稳定性', 10],
  ['创新展示', 5]
]

export function createChecklist() {
  return checklistTexts.map(([category, text], index) => ({
    id: `check-${index + 1}`,
    category,
    text,
    checked: false
  }))
}

export function createScoreItems() {
  return defaultScoreItems.map(([name, maxScore], index) => ({
    id: `score-${index + 1}`,
    name,
    maxScore,
    score: 0,
    reasons: []
  }))
}

function normalizeScoreItem(item = {}, index = 0) {
  const maxScore = Math.max(0, Number(item.maxScore) || defaultScoreItems[index]?.[1] || 0)
  return {
    id: item.id || `score-${index + 1}`,
    name: item.name || defaultScoreItems[index]?.[0] || '评分项',
    maxScore,
    score: Math.min(maxScore, Math.max(0, Number(item.score) || 0)),
    reasons: Array.isArray(item.reasons) ? item.reasons.filter(Boolean) : []
  }
}

function normalizeStage(stage = {}, index = 0) {
  const nextStage = {
    id: stage.id || `stage-${index + 1}`,
    name: stage.name || `阶段${index + 1}`,
    minutes: Number(stage.minutes) || 0
  }

  if (stage.plannedSeconds !== undefined) nextStage.plannedSeconds = Number(stage.plannedSeconds) || 0
  if (stage.usedSeconds !== undefined) nextStage.usedSeconds = Math.max(0, Math.floor(Number(stage.usedSeconds) || 0))
  if (stage.usedMilliseconds !== undefined) nextStage.usedMilliseconds = Math.max(0, Math.floor(Number(stage.usedMilliseconds) || 0))

  return nextStage
}

function normalizeMarker(marker = {}, index = 0) {
  const timeSeconds = Math.max(0, Math.floor(Number(marker.timeSeconds) || Math.floor((Number(marker.timeMilliseconds) || 0) / 1000)))
  return {
    id: marker.id || `marker-${index + 1}`,
    timeSeconds,
    timeMilliseconds: marker.timeMilliseconds !== undefined ? Math.max(0, Math.floor(Number(marker.timeMilliseconds) || 0)) : undefined,
    timeText: marker.timeText || formatDuration(timeSeconds),
    stageName: marker.stageName || '',
    type: marker.type || '未分类',
    note: marker.note || '',
    createdAt: marker.createdAt || ''
  }
}

function normalizeStageDeviation(item = {}, index = 0) {
  const plannedSeconds = Math.max(0, Math.floor(Number(item.plannedSeconds) || 0))
  const actualSeconds = Math.max(0, Math.floor(Number(item.actualSeconds) || 0))
  const rawDeviation = Number(item.deviationSeconds)
  const deviationSeconds = Number.isNaN(rawDeviation) ? actualSeconds - plannedSeconds : Math.floor(rawDeviation)
  return {
    id: item.id || `stage-deviation-${index + 1}`,
    name: item.name || `阶段${index + 1}`,
    plannedSeconds,
    actualSeconds,
    deviationSeconds,
    plannedText: item.plannedText || formatDuration(plannedSeconds),
    actualText: item.actualText || formatDuration(actualSeconds),
    deviationText: item.deviationText || formatDuration(Math.abs(deviationSeconds)),
    resultText: item.resultText || (deviationSeconds > 0 ? `超出${formatDuration(deviationSeconds)}` : deviationSeconds < 0 ? `节省${formatDuration(Math.abs(deviationSeconds))}` : '持平')
  }
}

export function normalizeTrainingRecord(record = {}) {
  const stages = Array.isArray(record.stages) ? record.stages.map(normalizeStage) : []
  const explicitStageDeviations = Array.isArray(record.stageDeviations) ? record.stageDeviations.map(normalizeStageDeviation) : []
  const computedStageDeviations = explicitStageDeviations.length ? explicitStageDeviations : calcStageDeviation(stages)
  const usedMilliseconds = Math.max(0, Math.floor(Number(record.usedMilliseconds) || 0))
  const usedSeconds = Math.max(0, Math.floor(Number(record.usedSeconds) || (usedMilliseconds ? Math.floor(usedMilliseconds / 1000) : 0)))

  const totalScore = Math.min(100, Math.max(0, Number(record.totalScore) || 0))

  return {
    ...clone(record),
    id: record.id || createId('record'),
    templateId: record.templateId || '',
    templateName: record.templateName || '',
    startedAt: record.startedAt || '',
    endedAt: record.endedAt || '',
    totalSeconds: Math.max(0, Math.floor(Number(record.totalSeconds) || 0)),
    targetSeconds: Math.max(0, Math.floor(Number(record.targetSeconds) || 0)),
    usedSeconds,
    usedMilliseconds,
    isOvertime: Boolean(record.isOvertime),
    stages,
    checklist: Array.isArray(record.checklist) ? clone(record.checklist) : [],
    markers: Array.isArray(record.markers) ? record.markers.map(normalizeMarker) : [],
    stageDeviations: computedStageDeviations,
    scores: Array.isArray(record.scores) ? record.scores.map(normalizeScoreItem) : [],
    totalScore,
    level: getScoreLevel(totalScore),
    notes: record.notes || '',
    nextPlan: record.nextPlan || '',
    report: record.report || '',
    reportImagePath: record.reportImagePath || '',
    createdAt: record.createdAt || record.startedAt || new Date().toISOString()
  }
}

export function normalizeTemplate(template = {}) {
  const totalMinutes = Math.max(1, Number(template.totalMinutes) || 60)
  const targetMinutes = Math.min(totalMinutes, Math.max(1, Number(template.targetMinutes) || totalMinutes))
  const normalizedStages = Array.isArray(template.stages) ? template.stages.map(normalizeStage) : []
  return {
    ...clone(template),
    id: template.id || createId('template'),
    name: template.name || '未命名模板',
    totalMinutes,
    targetMinutes,
    stages: normalizedStages.length ? normalizedStages : [{ id: createId('stage'), name: '训练', minutes: totalMinutes }],
    checklist: Array.isArray(template.checklist) && template.checklist.length ? clone(template.checklist) : createChecklist(),
    scoreItems: Array.isArray(template.scoreItems) && template.scoreItems.length ? template.scoreItems.map(normalizeScoreItem) : createScoreItems(),
    isDefault: Boolean(template.isDefault),
    createdAt: template.createdAt || new Date().toISOString()
  }
}
