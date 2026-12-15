import { http } from './request'

/** 定时任务执行报表（周期任务 + 最近执行 + 队列统计） */
export interface JobStats {
  succeeded: number
  failed: number
  processing: number
  enqueued: number
}

export interface RecurringJobRow {
  id: string
  name: string
  cron: string
  cronText: string
  lastExecution?: string | null
  nextExecution?: string | null
  lastJobId?: string | null
  /** Succeeded / Failed / Processing / never / unknown */
  lastState: string
}

export interface JobRunRow {
  jobId: string
  name: string
  /** success / failed */
  state: string
  at?: string | null
  error?: string | null
}

export interface JobReport {
  enabled: boolean
  error?: string | null
  serverTime: string
  stats: JobStats
  recurring: RecurringJobRow[]
  recent: JobRunRow[]
}

export function getJobReport() {
  return http.get<JobReport>('/api/admin/jobs/report')
}

export function triggerRecurringJob(id: string) {
  return http.post<{ id: string; triggered: boolean }>(`/api/admin/jobs/recurring/${encodeURIComponent(id)}/trigger`)
}
