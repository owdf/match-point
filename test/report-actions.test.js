import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { useReportActions } from '../utils/report-actions.js'
import { getTrainingRecordById, getTrainingRecords, saveTrainingRecord } from '../utils/storage.js'

function reportPlatform(t) {
  const previous = globalThis.uni
  t.after(() => { globalThis.uni = previous })
  const values = new Map()
  const pending = []
  const notices = []
  const clipboard = []
  globalThis.uni = {
    getStorageSync: key => values.get(key),
    setStorageSync: (key, value) => values.set(key, structuredClone(value)),
    setClipboardData: request => clipboard.push(request),
    showToast: options => notices.push(options),
    showModal: options => notices.push(options),
    saveImageToPhotosAlbum: ({ success }) => success(),
    createCanvasContext(canvasId, component) {
      assert.equal(component.id, canvasId)
      return {
        setFillStyle() {}, fillRect() {}, setFontSize() {}, fillText() {},
        setStrokeStyle() {}, setLineWidth() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
        draw: (_, done) => done()
      }
    },
    canvasToTempFilePath(options, component) {
      pending.push({ ...options, component })
    }
  }
  return { pending, notices, clipboard }
}

function reportPage(id, canvasId = 'reportCanvas') {
  const record = ref(id ? saveTrainingRecord({ id, templateName: id, notes: '复盘' }) : null)
  const component = { id: canvasId }
  return { record, component, ...useReportActions(record, canvasId, component) }
}

test('copy reflects current report text and only announces clipboard success', async t => {
  const { pending, clipboard, notices } = reportPlatform(t)
  const page = reportPage(null)
  assert.equal(page.reportText.value, '')
  await page.exportReportImage()
  assert.equal(pending.length, 0)
  page.record.value = { templateName: '答辩', notes: '更新后的备注' }
  page.copyReport()
  assert.match(clipboard[0].data, /答辩/)
  assert.match(clipboard[0].data, /更新后的备注/)
  assert.deepEqual(notices, [])
  clipboard[0].success()
  assert.deepEqual(notices, [{ title: '已复制', icon: 'success' }])
})

test('report and history keep independent canvases and locks when finishing out of order', async t => {
  const { pending, notices } = reportPlatform(t)
  const report = reportPage('new')
  const detail = reportPage('old', 'detailReportCanvas')
  const first = report.exportReportImage()
  await report.exportReportImage()
  assert.equal(detail.savingImage.value, false)
  const second = detail.exportReportImage()
  assert.deepEqual(pending.map(item => item.canvasId), ['reportCanvas', 'detailReportCanvas'])
  assert.equal(pending[0].component, report.component)
  assert.equal(pending[1].component, detail.component)
  pending[1].success({ tempFilePath: 'history.png' })
  await second
  assert.equal(report.savingImage.value, true)
  assert.equal(detail.savingImage.value, false)
  assert.equal(getTrainingRecordById('new').reportImagePath, '')
  pending[0].success({ tempFilePath: 'new.png' })
  await first
  assert.equal(report.savingImage.value, false)
  assert.equal(getTrainingRecords().length, 2)
  for (const [page, path] of [[report, 'new.png'], [detail, 'history.png']]) {
    assert.equal(page.record.value.reportImagePath, path)
    assert.equal(getTrainingRecordById(page.record.value.id).reportImagePath, path)
    assert.equal(page.record.value.notes, '复盘')
  }
  assert.deepEqual(notices.map(item => item.title), ['已保存到相册', '已保存到相册'])
})

test('an unavailable or rejected album still leaves the generated path on the record', async t => {
  const { pending, notices } = reportPlatform(t)
  const page = reportPage('album')
  delete uni.saveImageToPhotosAlbum
  for (const [path, reason] of [['web.png', '当前平台不支持直接保存图片'], ['app.png', '相册权限不足']]) {
    const task = page.exportReportImage()
    pending.shift().success({ tempFilePath: path })
    await task
    assert.equal(getTrainingRecordById('album').reportImagePath, path)
    assert.equal(page.savingImage.value, false)
    const notice = notices.shift()
    assert.equal(notice.title, '图片已生成')
    assert.equal(notice.showCancel, false)
    assert.ok(notice.content.includes(reason))
    uni.saveImageToPhotosAlbum = ({ fail }) => fail({ errMsg: '相册权限不足' })
  }
})

test('canvas and storage failures preserve the previous image, release the lock and allow a retry', async t => {
  const { pending, notices } = reportPlatform(t)
  const page = reportPage('retry')
  page.record.value = saveTrainingRecord({ ...page.record.value, reportImagePath: 'previous.png' })
  const write = uni.setStorageSync
  for (const failAt of ['canvas', 'storage']) {
    const task = page.exportReportImage()
    if (failAt === 'canvas') pending.shift().fail(new Error('画布不可用'))
    else {
      uni.setStorageSync = () => { throw new Error('存储空间不足') }
      pending.shift().success({ tempFilePath: 'unsaved.png' })
    }
    await task
    assert.equal(page.savingImage.value, false)
    assert.equal(page.record.value.reportImagePath, 'previous.png')
    assert.equal(getTrainingRecordById('retry').reportImagePath, 'previous.png')
    assert.deepEqual(notices.shift(), { title: '导出失败，请复制报告文本', icon: 'none' })
  }
  uni.setStorageSync = write
  const task = page.exportReportImage()
  pending.shift().success({ tempFilePath: 'saved.png' })
  await task
  assert.equal(getTrainingRecordById('retry').reportImagePath, 'saved.png')
})

test('a late callback cannot attach an image to a different record on the same page', async t => {
  const { pending, notices } = reportPlatform(t)
  const page = reportPage('first')
  const task = page.exportReportImage()
  page.record.value = saveTrainingRecord({ id: 'second' })
  pending.shift().success({ tempFilePath: 'first.png' })
  await task
  assert.equal(page.savingImage.value, false)
  assert.equal(page.record.value.id, 'second')
  assert.equal(getTrainingRecordById('second').reportImagePath, '')
  assert.deepEqual(notices, [])
})
