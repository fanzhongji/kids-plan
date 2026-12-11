export const SCOPES = [
  { id: 'school', label: '校内' },
  { id: 'outside', label: '校外' },
]
export const scopeLabel = (id) => SCOPES.find((s) => s.id === id)?.label ?? ''

export const BASE_SUBJECTS = ['语文', '数学', '英语']

// 常见作业，点一下就能加，加完还能改名字（比如"背单词"改成"背单词 Unit3"）
export const TEMPLATES = {
  语文: ['背诵课文', '默写生字', '课外阅读', '练字', '写作文', '语文练习册'],
  数学: ['口算', '数学练习册', '做试卷', '订正错题', '预习'],
  英语: ['背单词', '听读课文', '默写单词', '英语练习册', '读绘本'],
}

// 预估时间的选项（分钟），0 表示不填
export const MINUTE_CHOICES = [0, 5, 10, 15, 20, 30, 40, 50, 60, 90, 120]

// 按作业名里的关键词估一个默认时间，按小学生的一般速度；从上往下第一个对上的算数，取值都在 MINUTE_CHOICES 里
const MINUTE_GUESSES = [
  [['试卷', '卷子', '测试'], 40],
  [['作文'], 40],
  [['钢琴', '练琴', '乐器'], 30],
  [['日记', '周记'], 20],
  [['练习册', '习题', '练习'], 20],
  [['阅读', '读书', '看书'], 20],
  [['绘本'], 15],
  [['背诵', '背课文'], 15],
  [['订正', '错题'], 15],
  [['练字', '字帖'], 15],
  [['听读', '朗读', '跟读', '听录音'], 10],
  [['单词', '生字', '默写', '听写'], 10],
  [['口算', '计算'], 10],
  [['预习', '复习'], 10],
  [['跳绳', '跑步', '运动'], 10],
]

export function guessMinutes(title, fallback = 15) {
  const hit = MINUTE_GUESSES.find(([words]) => words.some((w) => title.includes(w)))
  return hit ? hit[1] : fallback
}

export function fmtMinutes(n) {
  if (!n) return ''
  const h = Math.floor(n / 60)
  const m = n % 60
  if (!h) return `${m} 分钟`
  return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`
}

/** 一组任务的预估时间合计；没填时间的不算 */
export const sumMinutes = (tasks) => tasks.reduce((n, t) => n + (t.minutes || 0), 0)

const FIXED_COLORS = { 语文: '#e8590c', 数学: '#1c7ed6', 英语: '#2f9e44' }
const EXTRA_COLORS = ['#9c36b5', '#e64980', '#0c8599', '#f08c00', '#5c7cfa', '#66a80f']

export function subjectColor(name) {
  if (FIXED_COLORS[name]) return FIXED_COLORS[name]
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return EXTRA_COLORS[h % EXTRA_COLORS.length]
}

function subjectRank(name) {
  const i = BASE_SUBJECTS.indexOf(name)
  return i === -1 ? BASE_SUBJECTS.length : i
}

/** 同一批作业里的先后：按布置顺序；以前的任务没有顺序，按名字排，"作业 2"在"作业 10"前面 */
export const byOrder = (a, b) =>
  (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title, 'zh', { numeric: true })

export function sortTasks(list) {
  return [...list].sort(
    (a, b) =>
      subjectRank(a.subject) - subjectRank(b.subject) ||
      a.subject.localeCompare(b.subject, 'zh') ||
      a.createdAt.localeCompare(b.createdAt) ||
      byOrder(a, b),
  )
}
