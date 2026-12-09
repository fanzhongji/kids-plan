import Dexie from 'dexie'

// 以后改表结构时加 db.version(2)，Dexie 会在原数据上升级
export const db = new Dexie('kid-planner')
db.version(1).stores({
  // task: { id, groupId, scope, subject, title, minutes, planDate, dueDate, postponedFrom: [日期], doneAt, createdAt }
  tasks: 'id, planDate, groupId, *postponedFrom',
  // group: 一次布置的作业 { id, scope, subject, assignedDate, dueDate, createdAt }
  groups: 'id',
  settings: 'key',
})
