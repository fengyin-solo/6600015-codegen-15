import { useState, useMemo } from 'react'
import { Card, Input, Select, DatePicker, Table, Tag, Button, Space, Drawer, Descriptions, Row, Col, Statistic } from 'antd'
import { SearchOutlined, ReloadOutlined } from '@ant-design/icons'
import { useTaskStore } from '../store/tasks'
import type { Task, TaskStatus, TaskResult } from '../types'
import dayjs from 'dayjs'

const { RangePicker } = DatePicker

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: 'default',
  running: 'processing',
  success: 'success',
  failed: 'error',
  retry: 'warning',
}

export default function ArchivePanel() {
  const store = useTaskStore()
  const [keyword, setKeyword] = useState('')
  const [assignee, setAssignee] = useState<string | undefined>(undefined)
  const [result, setResult] = useState<TaskResult>('all')
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)

  const filteredTasks = useMemo(() => {
    return store.filterArchivedTasks({
      keyword: keyword || undefined,
      assignee,
      result,
      startTime: dateRange?.[0]?.valueOf(),
      endTime: dateRange?.[1]?.endOf('day')?.valueOf(),
    })
  }, [store, keyword, assignee, result, dateRange])

  const successCount = filteredTasks.filter(t => t.status === 'success').length
  const failedCount = filteredTasks.filter(t => t.status === 'failed').length

  const handleReset = () => {
    setKeyword('')
    setAssignee(undefined)
    setResult('all')
    setDateRange(null)
  }

  const columns = [
    {
      title: '任务ID',
      dataIndex: 'id',
      key: 'id',
      width: 160,
    },
    {
      title: '任务名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s: TaskStatus) => <Tag color={STATUS_COLORS[s]}>{s}</Tag>,
    },
    {
      title: '负责人',
      dataIndex: 'assignee',
      key: 'assignee',
      width: 100,
    },
    {
      title: '执行节点',
      dataIndex: 'node',
      key: 'node',
      width: 140,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (t: number) => new Date(t).toLocaleString(),
    },
    {
      title: '完成时间',
      dataIndex: 'completedAt',
      key: 'completedAt',
      width: 170,
      render: (t?: number) => t ? new Date(t).toLocaleString() : '-',
    },
    {
      title: '归档时间',
      dataIndex: 'archivedAt',
      key: 'archivedAt',
      width: 170,
      render: (t?: number) => t ? new Date(t).toLocaleString() : '-',
    },
    {
      title: '耗时',
      key: 'duration',
      width: 100,
      render: (_: any, r: Task) => r.duration ? `${(r.duration / 1000).toFixed(1)}s` : '-',
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_: any, r: Task) => (
        <Space>
          <Button size="small" onClick={() => { setSelectedTask(r); setDrawerOpen(true) }}>
            详情
          </Button>
          <Button size="small" type="primary" onClick={() => store.unarchiveTask(r.id)}>
            取消归档
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <Statistic title="归档任务总数" value={store.archivedTasks.length} />
          </Col>
          <Col span={6}>
            <Statistic title="筛选结果" value={filteredTasks.length} valueStyle={{ color: '#1890ff' }} />
          </Col>
          <Col span={6}>
            <Statistic title="成功" value={successCount} valueStyle={{ color: '#52c41a' }} />
          </Col>
          <Col span={6}>
            <Statistic title="失败" value={failedCount} valueStyle={{ color: '#ff4d4f' }} />
          </Col>
        </Row>

        <Space wrap size="middle">
          <Input
            placeholder="搜索任务ID或名称"
            prefix={<SearchOutlined />}
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            style={{ width: 220 }}
            allowClear
          />
          <Select
            placeholder="选择负责人"
            value={assignee}
            onChange={setAssignee}
            style={{ width: 150 }}
            allowClear
          >
            {store.assignees.map(a => (
              <Select.Option key={a} value={a}>{a}</Select.Option>
            ))}
          </Select>
          <Select
            placeholder="执行结果"
            value={result}
            onChange={v => setResult(v as TaskResult)}
            style={{ width: 130 }}
          >
            <Select.Option value="all">全部</Select.Option>
            <Select.Option value="success">成功</Select.Option>
            <Select.Option value="failed">失败</Select.Option>
          </Select>
          <RangePicker
            value={dateRange as any}
            onChange={(dates) => setDateRange(dates as any)}
            style={{ width: 280 }}
          />
          <Button icon={<ReloadOutlined />} onClick={handleReset}>
            重置
          </Button>
        </Space>
      </Card>

      <Table
        dataSource={filteredTasks}
        columns={columns}
        rowKey="id"
        size="small"
        pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: ['10', '20', '50'] }}
        scroll={{ x: 1300 }}
      />

      <Drawer title="归档任务详情" open={drawerOpen} onClose={() => setDrawerOpen(false)} width={480}>
        {selectedTask && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="任务ID">{selectedTask.id}</Descriptions.Item>
              <Descriptions.Item label="任务名称">{selectedTask.name}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={STATUS_COLORS[selectedTask.status]}>{selectedTask.status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="负责人">{selectedTask.assignee}</Descriptions.Item>
              <Descriptions.Item label="执行节点">{selectedTask.node}</Descriptions.Item>
              <Descriptions.Item label="重试次数">{selectedTask.retries}/{selectedTask.maxRetries}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{new Date(selectedTask.createdAt).toLocaleString()}</Descriptions.Item>
              <Descriptions.Item label="开始时间">
                {selectedTask.startedAt ? new Date(selectedTask.startedAt).toLocaleString() : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="完成时间">
                {selectedTask.completedAt ? new Date(selectedTask.completedAt).toLocaleString() : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="归档时间">
                {selectedTask.archivedAt ? new Date(selectedTask.archivedAt).toLocaleString() : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="耗时">
                {selectedTask.duration ? `${(selectedTask.duration / 1000).toFixed(1)}s` : '-'}
              </Descriptions.Item>
            </Descriptions>
            <h4 style={{ marginTop: 16 }}>执行日志</h4>
            <pre style={{ background: '#1f1f1f', padding: 12, borderRadius: 8, fontSize: 12, maxHeight: 300, overflow: 'auto' }}>
              {selectedTask.logs.join('\n')}
            </pre>
          </>
        )}
      </Drawer>
    </div>
  )
}
