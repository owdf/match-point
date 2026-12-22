export function summarizeTraining(records) {
  const count = records.length
  const totalScore = records.reduce((sum, item) => sum + (Number(item.totalScore) || 0), 0)
  const totalUsedSeconds = records.reduce((sum, item) => sum + (Number(item.usedSeconds) || 0), 0)
  const highestScore = records.reduce((max, item) => Math.max(max, Number(item.totalScore) || 0), 0)
  const overtimeCount = records.filter((item) => item.isOvertime).length
  const lowItemMap = Object.create(null)
  const markerTypeMap = Object.create(null)
  const scoreReasonMap = Object.create(null)
  const overtimeStageMap = Object.create(null)
  let markerCount = 0

  records.forEach((record) => {
    ;(record.scores || []).forEach((item) => {
      const maxScore = Number(item.maxScore) || 0
      const score = Number(item.score) || 0
      if (maxScore && score / maxScore < 0.75) {
        lowItemMap[item.name] = (lowItemMap[item.name] || 0) + 1
      }
      ;(Array.isArray(item.reasons) ? item.reasons : []).forEach((reason) => {
        scoreReasonMap[reason] = (scoreReasonMap[reason] || 0) + 1
      })
    })

    ;(record.markers || []).forEach((marker) => {
      markerCount += 1
      const type = marker.type || '未分类'
      markerTypeMap[type] = (markerTypeMap[type] || 0) + 1
    })

    ;(record.stageDeviations || []).forEach((stage) => {
      if (Number(stage.deviationSeconds) <= 0) return
      if (!overtimeStageMap[stage.name]) {
        overtimeStageMap[stage.name] = { name: stage.name, count: 0, totalSeconds: 0 }
      }
      overtimeStageMap[stage.name].count += 1
      overtimeStageMap[stage.name].totalSeconds += Number(stage.deviationSeconds) || 0
    })
  })

  const byCount = (counts) => Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const commonOvertimeStages = Object.keys(overtimeStageMap)
    .map((name) => overtimeStageMap[name])
    .sort((a, b) => b.count - a.count || b.totalSeconds - a.totalSeconds)

  return {
    count,
    averageScore: count ? Math.round((totalScore / count) * 10) / 10 : 0,
    highestScore,
    averageUsedSeconds: count ? Math.round(totalUsedSeconds / count) : 0,
    overtimeCount,
    markerCount,
    averageMarkerCount: count ? Math.round((markerCount / count) * 10) / 10 : 0,
    recentRecords: records.slice(0, 7),
    commonLowItems: byCount(lowItemMap),
    commonMarkerTypes: byCount(markerTypeMap),
    commonScoreReasons: byCount(scoreReasonMap),
    commonOvertimeStages
  }
}
