import { getScoreLevel } from './report.js'
import { getFormattedDate } from './time.js'
import { clone, createId, normalizeTemplate, normalizeTrainingRecord } from './training-data.js'
import { createEmptyTemplate, getDefaultTemplates, getDefaultPrecheckState } from './templates.js'
import { BACKUP_VERSION, parseBackup, replaceBackupEntries } from './backup.js'
import { summarizeTraining } from './statistics.js'

export { createEmptyTemplate, getDefaultTemplates, getDefaultPrecheckState, BACKUP_VERSION }

export const TEMPLATE_KEY = 'skill_training_templates'
export const RECORD_KEY = 'skill_training_records'
export const CURRENT_TRAINING_KEY = 'skill_current_training'
export const PRECHECK_KEY = 'MATCH_POINT_PRECHECK'
export const SETTINGS_KEY = 'MATCH_POINT_SETTINGS'

function readStorage(key, defaultValue) {
  try {
    const value = uni.getStorageSync(key)
    return value === undefined || value === null || value === '' ? defaultValue : value
  } catch (error) {
    return defaultValue
  }
}

function writeStorage(key, value) {
  uni.setStorageSync(key, value)
}

function removeStorage(key) {
  try {
    uni.removeStorageSync(key)
  } catch (error) {
    writeStorage(key, null)
  }
}

function withDefaultTemplates(templates) {
  const ids = new Set(templates.map(item => item.id))
  const missing = getDefaultTemplates().filter(item => !ids.has(item.id)).map(normalizeTemplate)
  return [...missing, ...templates]
}

export function initDefaultTemplates() {
  const stored = readStorage(TEMPLATE_KEY, [])
  const templates = Array.isArray(stored) ? stored.map(normalizeTemplate) : []
  const merged = withDefaultTemplates(templates)
  if (merged.length !== templates.length) writeStorage(TEMPLATE_KEY, merged)
  return clone(merged)
}

export function getTemplates() {
  const templates = initDefaultTemplates()
  return templates.sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1
    if (!a.isDefault && b.isDefault) return 1
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  })
}

export function getTemplateById(id) {
  return getTemplates().find((item) => item.id === id)
}

export function saveTemplate(template) {
  const templates = getTemplates()
  const now = new Date().toISOString()
  const nextTemplate = normalizeTemplate({
    ...template,
    id: template.id || createId('template'),
    isDefault: false,
    createdAt: template.createdAt || now
  })

  const index = templates.findIndex((item) => item.id === nextTemplate.id)
  if (index >= 0) {
    templates.splice(index, 1, nextTemplate)
  } else {
    templates.push(nextTemplate)
  }

  writeStorage(TEMPLATE_KEY, templates)
  return clone(nextTemplate)
}

export function deleteTemplate(id) {
  const templates = getTemplates().filter((item) => item.id !== id || item.isDefault)
  writeStorage(TEMPLATE_KEY, templates)
}

export function getTrainingRecords() {
  const records = readStorage(RECORD_KEY, [])
  return (Array.isArray(records) ? records : [])
    .map(normalizeTrainingRecord)
    .sort((a, b) => new Date(b.createdAt || b.startedAt) - new Date(a.createdAt || a.startedAt))
}

export function getTrainingRecordById(id) {
  return getTrainingRecords().find((item) => item.id === id)
}

export function saveTrainingRecord(record) {
  const records = getTrainingRecords()
  const nextRecord = normalizeTrainingRecord({
    ...record,
    id: record.id || createId('record'),
    level: record.level || getScoreLevel(record.totalScore),
    createdAt: record.createdAt || new Date().toISOString()
  })

  const index = records.findIndex((item) => item.id === nextRecord.id)
  if (index >= 0) {
    records.splice(index, 1, nextRecord)
  } else {
    records.unshift(nextRecord)
  }

  writeStorage(RECORD_KEY, records)
  return clone(nextRecord)
}

export function deleteTrainingRecord(id) {
  const records = getTrainingRecords().filter((item) => item.id !== id)
  writeStorage(RECORD_KEY, records)
}

export function saveCurrentTraining(training) {
  writeStorage(CURRENT_TRAINING_KEY, normalizeTrainingRecord(training))
}

export function getCurrentTraining() {
  const current = readStorage(CURRENT_TRAINING_KEY, null)
  return current ? normalizeTrainingRecord(current) : null
}

export function clearCurrentTraining() {
  removeStorage(CURRENT_TRAINING_KEY)
}

export function getPrecheckState() {
  const defaults = getDefaultPrecheckState()
  const stored = readStorage(PRECHECK_KEY, null)
  const checkedMap = {}

  if (stored && Array.isArray(stored.groups)) {
    stored.groups.forEach((group) => {
      ;(group.items || []).forEach((item) => {
        checkedMap[item.id] = Boolean(item.checked)
      })
    })
  }

  return {
    updatedAt: stored?.updatedAt || '',
    groups: defaults.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        checked: Boolean(checkedMap[item.id])
      }))
    }))
  }
}

function preparePrecheck(state) {
  const defaults = getDefaultPrecheckState()
  const sourceGroups = Array.isArray(state?.groups) ? state.groups : defaults.groups
  return {
    updatedAt: new Date().toISOString(),
    groups: defaults.groups.map((group) => {
      const savedGroup = sourceGroups.find((item) => item.name === group.name) || {}
      const savedItems = Array.isArray(savedGroup.items) ? savedGroup.items : []
      return {
        ...group,
        items: group.items.map((item) => {
          const savedItem = savedItems.find((target) => target.id === item.id)
          return {
            ...item,
            checked: Boolean(savedItem?.checked)
          }
        })
      }
    })
  }
}

export function savePrecheckState(state) {
  const nextState = preparePrecheck(state)
  writeStorage(PRECHECK_KEY, nextState)
  return clone(nextState)
}

export function resetPrecheckState() {
  const state = getDefaultPrecheckState()
  writeStorage(PRECHECK_KEY, state)
  return clone(state)
}

export function getSettings() {
  return clone(readStorage(SETTINGS_KEY, {}))
}

export function saveSettings(settings = {}) {
  writeStorage(SETTINGS_KEY, clone(settings))
}

export function getLocalBackupData() {
  return {
    app: '赛点',
    version: BACKUP_VERSION,
    exportedAt: getFormattedDate(new Date()),
    templates: getTemplates(),
    records: getTrainingRecords(),
    precheck: getPrecheckState(),
    settings: {
      ...getSettings(),
      currentTraining: getCurrentTraining()
    }
  }
}

export function exportLocalBackupText() {
  return JSON.stringify(getLocalBackupData(), null, 2)
}

export function importLocalBackupData(input) {
  const { templates, records, precheck, settings, currentTraining } = parseBackup(input)
  replaceBackupEntries([
    [TEMPLATE_KEY, withDefaultTemplates(templates)],
    [RECORD_KEY, records],
    [PRECHECK_KEY, preparePrecheck(precheck)],
    [SETTINGS_KEY, settings],
    [CURRENT_TRAINING_KEY, currentTraining]
  ])
  return { templateCount: templates.length, recordCount: records.length }
}

export function clearAllLocalData() {
  removeStorage(TEMPLATE_KEY)
  removeStorage(RECORD_KEY)
  removeStorage(CURRENT_TRAINING_KEY)
  removeStorage(PRECHECK_KEY)
  removeStorage(SETTINGS_KEY)
  initDefaultTemplates()
}

export function getStatistics() {
  return summarizeTraining(getTrainingRecords())
}
