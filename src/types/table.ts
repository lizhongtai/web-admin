/** 时间列的展示格式（AppTable 统一按 @/utils/date 渲染，禁止列上直接渲染后端 ISO 串） */
export type TimeColumnFormat = 'datetime' | 'datetimeShort' | 'datetimeSeconds' | 'date' | 'time'

/** 通用表格列定义（AppTable 使用） */
export interface TableColumn {
  prop: string
  label: string
  width?: number
  minWidth?: number
  slot?: string
  /** 时间列格式：声明后该列由 AppTable 统一格式化；prop 形如 xxxTime/xxxDate 的列即使不声明也会自动兜底 */
  format?: TimeColumnFormat
}
