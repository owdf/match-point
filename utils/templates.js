import { createChecklist, createId, createScoreItems } from './training-data.js'

function createTemplate(id, name, totalMinutes, targetMinutes, stages) {
  return {
    id,
    name,
    totalMinutes,
    targetMinutes,
    stages: stages.map((item, index) => ({
      id: `${id}-stage-${index + 1}`,
      name: item.name,
      minutes: item.minutes
    })),
    checklist: createChecklist(),
    scoreItems: createScoreItems(),
    isDefault: true,
    createdAt: '2026-05-06 00:00'
  }
}

export function getDefaultTemplates() {
  return [
    createTemplate('default-60min', '60分钟技能比赛训练', 60, 55, [
      { name: '设备检查', minutes: 5 },
      { name: '项目介绍', minutes: 8 },
      { name: '技术说明', minutes: 15 },
      { name: '系统演示', minutes: 20 },
      { name: '总结复盘', minutes: 7 },
      { name: '弹性时间', minutes: 5 }
    ]),
    createTemplate('default-55min', '55分钟冲刺训练', 55, 50, [
      { name: '准备检查', minutes: 5 },
      { name: '重点说明', minutes: 15 },
      { name: '系统演示', minutes: 25 },
      { name: '总结收尾', minutes: 10 }
    ]),
    createTemplate('default-defense', '项目答辩训练', 20, 18, [
      { name: '项目背景', minutes: 3 },
      { name: '技术方案', minutes: 5 },
      { name: '系统演示', minutes: 8 },
      { name: '总结亮点', minutes: 4 }
    ]),
    createTemplate('default-device', '设备调试训练', 45, 40, [
      { name: '设备检查', minutes: 8 },
      { name: '程序运行', minutes: 10 },
      { name: '功能测试', minutes: 15 },
      { name: '问题排查', minutes: 8 },
      { name: '记录总结', minutes: 4 }
    ])
  ]
}

export function createEmptyTemplate() {
  return {
    id: '',
    name: '',
    totalMinutes: 60,
    targetMinutes: 55,
    stages: [
      { id: createId('stage'), name: '', minutes: 5 }
    ],
    checklist: createChecklist(),
    scoreItems: createScoreItems(),
    isDefault: false,
    createdAt: ''
  }
}

const precheckTexts = [
  ['设备检查', ['设备是否通电', '电源线是否连接稳定', '数据线是否齐全', '关键模块是否固定', '传感器是否正常', '摄像头是否正常', '电机或执行器是否正常']],
  ['材料检查', ['PPT是否能正常打开', '演示文稿是否为最终版本', '讲解稿是否准备', '评分标准是否查看', '备用资料是否准备']],
  ['程序检查', ['程序是否能正常启动', '核心功能是否能运行', '测试数据是否准备', '异常情况是否测试', '是否关闭无关软件']],
  ['演示检查', ['演示流程是否熟悉', '关键亮点是否明确', '讲解顺序是否清楚', '是否预留总结时间']],
  ['备用方案', ['备用电源是否准备', '备用数据线是否准备', '程序异常时是否有说明方案', '设备异常时是否有替代演示方案']]
]

export function getDefaultPrecheckState() {
  return {
    updatedAt: '',
    groups: precheckTexts.map(([name, items], groupIndex) => ({
      name,
      items: items.map((text, itemIndex) => ({
        id: `precheck-${groupIndex + 1}-${itemIndex + 1}`,
        text,
        checked: false
      }))
    }))
  }
}
