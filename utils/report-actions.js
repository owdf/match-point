import { computed, ref } from 'vue'
import { saveReportImage } from './export.js'
import { generateTrainingReport } from './report.js'
import { saveTrainingRecord } from './storage.js'

export function useReportActions(record, canvasId, component) {
  const savingImage = ref(false)
  const reportText = computed(() => record.value ? generateTrainingReport(record.value) : '')

  function copyReport() {
    uni.setClipboardData({
      data: reportText.value,
      success() {
        uni.showToast({ title: '已复制', icon: 'success' })
      }
    })
  }

  async function exportReportImage() {
    const source = record.value
    if (!source || savingImage.value) return
    savingImage.value = true
    try {
      const result = await saveReportImage(source, canvasId, component)
      if (record.value !== source) return
      record.value = saveTrainingRecord({
        ...source,
        reportImagePath: result.tempFilePath
      })

      if (result.saved) {
        uni.showToast({ title: '已保存到相册', icon: 'success' })
      } else {
        uni.showModal({
          title: '图片已生成',
          content: `${result.error || '当前平台未完成保存'}，可继续复制报告文本或在支持的 App 环境保存。`,
          showCancel: false
        })
      }
    } catch {
      uni.showToast({ title: '导出失败，请复制报告文本', icon: 'none' })
    } finally {
      savingImage.value = false
    }
  }

  return { reportText, savingImage, copyReport, exportReportImage }
}
