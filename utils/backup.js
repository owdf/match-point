import { normalizeTemplate, normalizeTrainingRecord } from './training-data.js'
import { getDefaultPrecheckState } from './templates.js'

export const BACKUP_VERSION = '1.4.0'

export function parseBackup(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input
  if (!data || typeof data !== 'object') throw new Error('备份数据格式不正确')
  if (!Array.isArray(data.templates)) throw new Error('备份缺少训练模板数据')
  if (!Array.isArray(data.records)) throw new Error('备份缺少训练记录数据')

  const templates = data.templates.map(normalizeTemplate)
  const records = data.records.map(normalizeTrainingRecord)
  const backupSettings = data.settings && typeof data.settings === 'object' ? data.settings : {}
  const { currentTraining, ...settings } = backupSettings
  return {
    templates, records, settings,
    precheck: data.precheck || getDefaultPrecheckState(),
    currentTraining: currentTraining ? normalizeTrainingRecord(currentTraining) : null
  }
}

// uni 存储不支持多键事务。写入失败时尽量恢复已写的键，并把失败告诉调用方。
export function replaceBackupEntries(entries) {
  const previous = entries.map(([key]) => [key, uni.getStorageSync(key)])
  let written = 0
  try {
    for (const [key, value] of entries) {
      if (value === null) uni.removeStorageSync(key)
      else uni.setStorageSync(key, value)
      written++
    }
  } catch (error) {
    let restored = true
    for (const [key, old] of previous.slice(0, written).reverse()) {
      try {
        if (old === undefined || old === '') uni.removeStorageSync(key)
        else uni.setStorageSync(key, old)
      } catch {
        restored = false
      }
    }
    if (!restored) throw new Error('导入失败，部分数据未能还原，请检查存储空间后重新导入备份')
    throw error
  }
}
