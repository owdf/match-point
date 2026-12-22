import test from 'node:test'
import assert from 'node:assert/strict'
import { useTrainingTimer } from '../utils/training-timer.js'
import { getCurrentTraining, getDefaultTemplates, saveCurrentTraining } from '../utils/storage.js'

function trainingClock(t) {
  let now = Date.parse('2026-05-01T00:00:00Z')
  const intervals = new Set()
  const previous = globalThis.uni
  const values = new Map()
  globalThis.uni = {
    getStorageSync: key => values.get(key),
    setStorageSync: (key, data) => values.set(key, structuredClone(data))
  }
  t.after(() => { globalThis.uni = previous })
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'setInterval', callback => {
    intervals.add(callback)
    return callback
  })
  t.mock.method(globalThis, 'clearInterval', callback => intervals.delete(callback))
  return ms => {
    now += ms
    assert.ok(intervals.size <= 1, 'only the visible page may tick')
    for (const callback of intervals) callback()
  }
}

test('timer, fullscreen, pause and delayed page teardown share one draft', t => {
  const tick = trainingClock(t)
  const template = getDefaultTemplates()[0]
  const normal = useTrainingTimer()
  const full = useTrainingTimer()
  assert.equal(normal.restore(template), false)
  normal.toggleTimer()
  tick(1370)
  normal.shiftStage(1)
  tick(300)
  normal.suspend('fullscreen')
  tick(500)
  assert.equal(full.restore(), true)
  assert.equal(full.elapsedMilliseconds.value, 2170)
  const marker = full.addMarker('重要节点')
  tick(500)
  full.toggleTimer()
  normal.suspend()
  tick(5000)
  full.suspend()
  normal.restore(template)
  assert.equal(normal.elapsedMilliseconds.value, 2670)
  assert.equal(normal.currentStageUsedMilliseconds.value, 1300)
  assert.equal(normal.editMarker(marker.id, '演示开始', '  检查  '), true)
  normal.toggleTimer()
  tick(1200)
  normal.suspend('finish')
  const saved = getCurrentTraining()
  assert.equal(saved.usedMilliseconds, 3870)
  assert.deepEqual(saved.stages.slice(0, 2).map(s => s.usedMilliseconds), [1370, 2500])
  assert.equal(saved.markers[0].note, '检查')
  assert.equal(saved.running, false)
  assert.ok(saved.endedAt)
  assert.equal(full.restore(), false)
})

test('a legacy running draft restores seconds, accounts for time away once, and alerts once', t => {
  const tick = trainingClock(t)
  const template = getDefaultTemplates()[0]
  template.targetMinutes = 1
  const startedAt = new Date(Date.now()).toISOString()
  saveCurrentTraining({
    templateId: template.id, running: true, usedSeconds: 56, startedAt,
    stages: [{ id: template.stages[0].id, usedSeconds: 56 }]
  })
  let alerts = 0
  const page = useTrainingTimer(() => alerts++)
  tick(2000)
  page.restore(template)
  assert.equal(page.elapsedMilliseconds.value, 58000)
  page.suspend()
  tick(500)
  page.restore(template)
  tick(2000)
  tick(1000)
  assert.equal(page.elapsedMilliseconds.value, 61500)
  assert.equal(page.currentStageUsedMilliseconds.value, 61500)
  assert.equal(alerts, 1)
  page.suspend()
})

test('an idle view never overwrites another template and a paused draft stays paused', t => {
  const tick = trainingClock(t)
  const [first, second] = getDefaultTemplates()
  const page = useTrainingTimer()
  page.restore(first)
  page.toggleTimer()
  tick(250)
  page.toggleTimer()
  page.suspend()
  page.restore(second)
  page.suspend()
  tick(5000)
  assert.equal(getCurrentTraining().templateId, first.id)
  page.restore(first)
  assert.equal(page.running.value, false)
  assert.equal(page.elapsedMilliseconds.value, 250)
  page.suspend()
})
