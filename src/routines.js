import { fromKey } from './dates.js'

// 星期用 Date.getDay() 的编号：0 是周日。显示时从周一排到周日
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
const WEEK_SHORT = ['日', '一', '二', '三', '四', '五', '六']
export const weekShort = (n) => WEEK_SHORT[n]

export const DAY_PRESETS = [
  { label: '每天', days: [0, 1, 2, 3, 4, 5, 6] },
  { label: '上学日', days: [1, 2, 3, 4, 5] },
  { label: '周末', days: [0, 6] },
]

// 常见的例行任务，点一下带上学科，学科和名字都还能改
export const ROUTINE_TEMPLATES = [
  { title: '读书', subject: '语文' },
  { title: '练字', subject: '语文' },
  { title: '口算', subject: '数学' },
  { title: '背单词', subject: '英语' },
  { title: '读英语绘本', subject: '英语' },
  { title: '跳绳', subject: '运动' },
]

const sameDays = (a, b) => a.length === b.length && a.every((d) => b.includes(d))

export function daysLabel(days) {
  const preset = DAY_PRESETS.find((p) => sameDays(p.days, days))
  if (preset) return preset.label
  return '每周' + WEEK_ORDER.filter((d) => days.includes(d)).map(weekShort).join('、')
}

/** 这条例行任务在 day 这天要不要做 */
export const routineOn = (r, day) => day >= r.startDate && r.days.includes(fromKey(day).getDay())

/** 同一条例行任务每天只生成一件，id 固定，重复生成也不会多出来 */
export const routineTaskId = (routineId, day) => `r:${routineId}:${day}`

export function routineTask(r, day) {
  return {
    id: routineTaskId(r.id, day),
    routineId: r.id,
    subject: r.subject,
    title: r.title,
    minutes: r.minutes || null,
    planDate: day,
    dueDate: null,
    postponedFrom: [],
    doneAt: null,
    createdAt: r.createdAt,
  }
}
