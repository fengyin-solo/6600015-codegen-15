import { create } from 'zustand'
import type { Task, ClusterNode, MetricsSnapshot, TaskStatus, TaskResult } from '../types'

const ASSIGNEES = ['张三', '李四', '王五', '赵六', '钱七']

function mockNodes(): ClusterNode[] {
  return Array.from({ length: 5 }, (_, i) => ({
    id: `node-${i + 1}`,
    name: i === 0 ? 'scheduler-main' : `worker-${i}`,
    type: i === 0 ? 'scheduler' as const : 'worker' as const,
    status: Math.random() > 0.1 ? 'online' as const : 'overloaded' as const,
    cpu: 20 + Math.random() * 60,
    memory: 30 + Math.random() * 50,
    tasks: Math.floor(Math.random() * 8),
    uptime: 3600 + Math.floor(Math.random() * 86400),
  }))
}

function randomAssignee(): string {
  return ASSIGNEES[Math.floor(Math.random() * ASSIGNEES.length)]
}

function mockTasks(nodes: ClusterNode[]): Task[] {
  const names = ['data_sync', 'email_batch', 'report_gen', 'cache_warm', 'log_rotate', 'db_backup', 'index_rebuild', 'health_check']
  return Array.from({ length: 12 }, (_, i) => {
    const status: TaskStatus[] = ['pending', 'running', 'success', 'failed']
    const s = status[Math.floor(Math.random() * 4)]
    const node = nodes[Math.floor(Math.random() * nodes.length)]
    return {
      id: `task-${1000 + i}`,
      name: names[i % names.length],
      status: s,
      node: node.name,
      assignee: randomAssignee(),
      createdAt: Date.now() - Math.floor(Math.random() * 600000),
      startedAt: s !== 'pending' ? Date.now() - Math.floor(Math.random() * 300000) : undefined,
      completedAt: (s === 'success' || s === 'failed') ? Date.now() - Math.floor(Math.random() * 60000) : undefined,
      retries: s === 'failed' ? Math.floor(Math.random() * 3) : 0,
      maxRetries: 3,
      duration: s === 'success' ? 1000 + Math.floor(Math.random() * 30000) : undefined,
      logs: [`[INFO] Task ${names[i % names.length]} started`, `[INFO] Processing on ${node.name}`],
      isArchived: false,
    }
  })
}

function mockArchivedTasks(nodes: ClusterNode[]): Task[] {
  const names = ['data_sync', 'email_batch', 'report_gen', 'cache_warm', 'log_rotate', 'db_backup', 'index_rebuild', 'health_check', 'data_migration', 'user_import', 'bill_export', 'system_cleanup']
  return Array.from({ length: 30 }, (_, i) => {
    const status: TaskStatus[] = ['success', 'failed']
    const s = status[Math.floor(Math.random() * 2)]
    const node = nodes[Math.floor(Math.random() * nodes.length)]
    const daysAgo = Math.floor(Math.random() * 90)
    const createdAt = Date.now() - daysAgo * 86400000 - Math.floor(Math.random() * 86400000)
    const duration = 1000 + Math.floor(Math.random() * 120000)
    return {
      id: `task-archived-${9000 + i}`,
      name: names[i % names.length],
      status: s,
      node: node.name,
      assignee: randomAssignee(),
      createdAt,
      startedAt: createdAt + Math.floor(Math.random() * 300000),
      completedAt: createdAt + Math.floor(Math.random() * 300000) + duration,
      archivedAt: createdAt + Math.floor(Math.random() * 300000) + duration + 3600000,
      retries: s === 'failed' ? Math.floor(Math.random() * 3) : 0,
      maxRetries: 3,
      duration,
      logs: [
        `[INFO] Task ${names[i % names.length]} started`,
        `[INFO] Processing on ${node.name}`,
        s === 'success' ? '[INFO] Task completed successfully' : '[ERROR] Task failed with timeout',
      ],
      isArchived: true,
    }
  })
}

const initialNodes = mockNodes()

export interface ArchiveFilter {
  keyword?: string
  assignee?: string
  result?: TaskResult
  startTime?: number
  endTime?: number
}

interface TaskStore {
  tasks: Task[]
  archivedTasks: Task[]
  nodes: ClusterNode[]
  metrics: MetricsSnapshot[]
  selectedTask: Task | null
  assignees: string[]
  addTask: (name: string, assignee?: string) => void
  retryTask: (id: string) => void
  cancelTask: (id: string) => void
  selectTask: (t: Task | null) => void
  refreshNodes: () => void
  addMetric: () => void
  archiveTask: (id: string) => void
  unarchiveTask: (id: string) => void
  archiveCompletedTasks: () => void
  filterArchivedTasks: (filter: ArchiveFilter) => Task[]
}

export const useTaskStore = create<TaskStore>((set, get) => ({
  tasks: mockTasks(initialNodes),
  archivedTasks: mockArchivedTasks(initialNodes),
  nodes: initialNodes,
  assignees: ASSIGNEES,
  metrics: Array.from({ length: 20 }, (_, i) => ({
    time: Date.now() - (20 - i) * 5000,
    totalTasks: 100 + i * 2,
    runningTasks: 3 + Math.floor(Math.random() * 5),
    successRate: 85 + Math.random() * 14,
    avgLatency: 500 + Math.random() * 2000,
    nodeCount: 5,
  })),
  selectedTask: null,
  addTask: (name, assignee) => {
    const task: Task = {
      id: `task-${Date.now()}`,
      name,
      status: 'pending',
      node: get().nodes[Math.floor(Math.random() * get().nodes.length)].name,
      assignee: assignee || randomAssignee(),
      createdAt: Date.now(),
      retries: 0,
      maxRetries: 3,
      logs: [`[INFO] Task ${name} queued`],
      isArchived: false,
    }
    set({ tasks: [task, ...get().tasks] })
  },
  retryTask: (id) => set({
    tasks: get().tasks.map(t => t.id === id ? { ...t, status: 'pending', retries: t.retries + 1, logs: [...t.logs, '[INFO] Retrying...'] } : t)
  }),
  cancelTask: (id) => set({
    tasks: get().tasks.map(t => t.id === id ? { ...t, status: 'failed' as TaskStatus, logs: [...t.logs, '[WARN] Cancelled by user'] } : t)
  }),
  selectTask: (t) => set({ selectedTask: t }),
  refreshNodes: () => set({ nodes: mockNodes() }),
  addMetric: () => {
    const m: MetricsSnapshot = {
      time: Date.now(),
      totalTasks: get().tasks.length,
      runningTasks: get().tasks.filter(t => t.status === 'running').length,
      successRate: (get().tasks.filter(t => t.status === 'success').length / Math.max(get().tasks.length, 1)) * 100,
      avgLatency: 500 + Math.random() * 2000,
      nodeCount: get().nodes.filter(n => n.status !== 'offline').length,
    }
    set({ metrics: [...get().metrics.slice(-30), m] })
  },
  archiveTask: (id) => {
    const task = get().tasks.find(t => t.id === id)
    if (!task) return
    const archivedTask: Task = {
      ...task,
      isArchived: true,
      archivedAt: Date.now(),
      completedAt: task.completedAt || Date.now(),
    }
    set({
      tasks: get().tasks.filter(t => t.id !== id),
      archivedTasks: [archivedTask, ...get().archivedTasks],
    })
  },
  unarchiveTask: (id) => {
    const task = get().archivedTasks.find(t => t.id === id)
    if (!task) return
    const unarchivedTask: Task = {
      ...task,
      isArchived: false,
      archivedAt: undefined,
    }
    set({
      archivedTasks: get().archivedTasks.filter(t => t.id !== id),
      tasks: [unarchivedTask, ...get().tasks],
    })
  },
  archiveCompletedTasks: () => {
    const completed = get().tasks.filter(t => t.status === 'success' || t.status === 'failed')
    if (completed.length === 0) return
    const now = Date.now()
    const newlyArchived = completed.map(t => ({
      ...t,
      isArchived: true,
      archivedAt: now,
      completedAt: t.completedAt || now,
    }))
    set({
      tasks: get().tasks.filter(t => t.status !== 'success' && t.status !== 'failed'),
      archivedTasks: [...newlyArchived, ...get().archivedTasks],
    })
  },
  filterArchivedTasks: (filter) => {
    const { keyword, assignee, result, startTime, endTime } = filter
    return get().archivedTasks.filter(task => {
      if (keyword && !task.name.toLowerCase().includes(keyword.toLowerCase()) && !task.id.toLowerCase().includes(keyword.toLowerCase())) {
        return false
      }
      if (assignee && task.assignee !== assignee) {
        return false
      }
      if (result && result !== 'all' && task.status !== result) {
        return false
      }
      if (startTime && task.createdAt < startTime) {
        return false
      }
      if (endTime && task.createdAt > endTime) {
        return false
      }
      return true
    })
  },
}))
