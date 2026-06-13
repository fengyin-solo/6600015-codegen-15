export type TaskStatus = 'pending' | 'running' | 'success' | 'failed' | 'retry'
export type NodeType = 'scheduler' | 'worker'
export type TaskResult = 'success' | 'failed' | 'all'

export interface Task {
  id: string
  name: string
  status: TaskStatus
  node: string
  assignee: string
  createdAt: number
  startedAt?: number
  completedAt?: number
  archivedAt?: number
  retries: number
  maxRetries: number
  duration?: number
  logs: string[]
  isArchived: boolean
}

export interface ClusterNode {
  id: string
  name: string
  type: NodeType
  status: 'online' | 'offline' | 'overloaded'
  cpu: number
  memory: number
  tasks: number
  uptime: number
}

export interface MetricsSnapshot {
  time: number
  totalTasks: number
  runningTasks: number
  successRate: number
  avgLatency: number
  nodeCount: number
}
