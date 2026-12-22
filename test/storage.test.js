import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const values = new Map()
globalThis.uni = {
  getStorageSync(key) {
    return values.get(key)
  },
  setStorageSync(key, value) {
    values.set(key, structuredClone(value))
  },
  removeStorageSync(key) {
    values.delete(key)
  }
}

const storage = await import('../utils/storage.js')

beforeEach(() => values.clear())

test('default templates initialize once', () => {
  assert.equal(storage.getTemplates().length, 4)
  assert.equal(storage.getTemplates().length, 4)
})

test('backup import replaces stale draft and clamps invalid data', () => {
  storage.saveCurrentTraining({ id: 'stale', totalScore: 20 })
  const result = storage.importLocalBackupData({
    templates: [{
      id: 'custom',
      name: '异常模板',
      totalMinutes: -5,
      targetMinutes: 999,
      stages: []
    }],
    records: [{
      id: 'record-1',
      totalScore: 999,
      scores: [{ name: '时间控制', maxScore: 20, score: 99 }]
    }],
    settings: { theme: 'light' }
  })

  assert.deepEqual(result, { templateCount: 1, recordCount: 1 })
  assert.equal(storage.getCurrentTraining(), null)
  const template = storage.getTemplateById('custom')
  assert.equal(template.totalMinutes, 1)
  assert.equal(template.targetMinutes, 1)
  assert.equal(template.stages.length, 1)
  const record = storage.getTrainingRecordById('record-1')
  assert.equal(record.totalScore, 100)
  assert.equal(record.level, '优秀')
  assert.equal(record.scores[0].score, 20)
})

test('backup round trip preserves records and current training', () => {
  storage.saveTrainingRecord({ id: 'record-1', templateName: '训练', totalScore: 88 })
  storage.saveCurrentTraining({ id: 'draft-1', templateId: 'default-60min', running: false })
  const backup = storage.exportLocalBackupText()
  storage.clearAllLocalData()
  storage.importLocalBackupData(backup)
  assert.equal(storage.getTrainingRecords().length, 1)
  assert.equal(storage.getCurrentTraining().id, 'draft-1')
})

test('a failed import restores the previous keys and leaves an unrelated draft intact', t => {
  storage.saveCurrentTraining({ id: 'original' })
  storage.getTemplates()
  storage.saveSettings({ label: 'old' })
  const before = structuredClone(values)
  const originalSet = uni.setStorageSync
  t.mock.method(uni, 'setStorageSync', (key, value) => {
    if (key === storage.SETTINGS_KEY) throw new Error('full')
    originalSet(key, value)
  })
  assert.throws(() => storage.importLocalBackupData({ templates: [], records: [] }), /full/)
  assert.deepEqual(values, before)
})

test('statistics combine repeated labels and count overtime separately', () => {
  storage.saveTrainingRecord({
    id: 'sample', totalScore: 60, usedSeconds: 70, isOvertime: true,
    scores: [{ name: '演示', score: 1, maxScore: 5, reasons: ['卡顿'] }],
    markers: [{ type: '卡顿' }, { type: '卡顿' }],
    stageDeviations: [{ name: '演示', deviationSeconds: 10 }]
  })
  const stats = storage.getStatistics()
  assert.equal(stats.overtimeCount, 1)
  assert.deepEqual(stats.commonMarkerTypes, [{ name: '卡顿', count: 2 }])
  assert.deepEqual(stats.commonOvertimeStages, [{ name: '演示', count: 1, totalSeconds: 10 }])
  assert.deepEqual(stats.commonScoreReasons, [{ name: '卡顿', count: 1 }])
  assert.equal(stats.averageScore, 60)
})
