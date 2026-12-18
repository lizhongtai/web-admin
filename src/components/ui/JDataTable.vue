<script setup lang="ts" generic="TData extends Record<string, any>">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  useVueTable,
  getCoreRowModel,
  FlexRender,
  type ColumnDef
} from '@tanstack/vue-table'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-vue-next'
import JEmpty from './JEmpty.vue'
import JButton from './JButton.vue'
import JPageSizeSelect from './JPageSizeSelect.vue'

export interface TableColumn<T = any> {
  key: string
  label: string
  width?: string
  minWidth?: string
  nowrap?: boolean
  fixed?: 'right' | false
  align?: 'left' | 'center' | 'right'
  format?: (row: T) => string
}

const props = withDefaults(
  defineProps<{
    data: TData[]
    columns: TableColumn<TData>[]
    loading?: boolean
    total?: number
    page?: number
    pageSize?: number
    pageSizeOptions?: number[]
    emptyTitle?: string
    emptyDescription?: string
    rowKey?: string
    highlightId?: string | number | null
    /** 默认开启视口自适应锁高：表格外框贴合屏幕剩余高度，仅内部数据区滚动，表头吸顶、分页固定底部 */
    viewportLocked?: boolean
  }>(),
  {
    loading: false,
    total: 0,
    page: 1,
    pageSize: 10,
    pageSizeOptions: () => [10, 20, 30, 50, 100, 200],
    emptyTitle: '暂无符合条件的记录',
    emptyDescription: '调整筛选条件试试，或点击右上角新增一条记录',
    rowKey: 'id',
    highlightId: null,
    viewportLocked: true
  }
)

const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [pageSize: number]
  'page-change': [page: number]
  'size-change': [pageSize: number]
  'row-click': [row: TData]
}>()

// 180ms 延迟骨架屏 + 首次加载完成前不闪空态
const cardRef = ref<HTMLElement | null>(null)
const scrollWrapRef = ref<HTMLElement | null>(null)
const lockedHeight = ref<number | null>(null)
let resizeTimer: number | null = null

function updateLockedHeight() {
  if (!props.viewportLocked || !cardRef.value) {
    lockedHeight.value = null
    return
  }
  const rect = cardRef.value.getBoundingClientRect()
  const avail = Math.floor(window.innerHeight - rect.top - 20)
  lockedHeight.value = Math.max(360, avail)
}

function scheduleHeightUpdate() {
  if (resizeTimer) window.clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => updateLockedHeight(), 32)
}

const cardStyle = computed(() =>
  props.viewportLocked && lockedHeight.value ? { height: `${lockedHeight.value}px` } : undefined
)

let ro: ResizeObserver | null = null
onMounted(() => {
  nextTick(() => {
    updateLockedHeight()
    window.setTimeout(updateLockedHeight, 120)
  })
  window.addEventListener('resize', scheduleHeightUpdate)
  if (typeof ResizeObserver !== 'undefined' && cardRef.value?.parentElement) {
    ro = new ResizeObserver(() => scheduleHeightUpdate())
    ro.observe(cardRef.value.parentElement)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', scheduleHeightUpdate)
  if (resizeTimer) window.clearTimeout(resizeTimer)
  ro?.disconnect()
})

watch(
  () => [props.page, props.pageSize],
  () => {
    if (scrollWrapRef.value) {
      scrollWrapRef.value.scrollTop = 0
    }
  }
)

const showSkeleton = ref(false)
const everLoaded = ref(false)
let skTimer: number | null = null

watch(
  () => props.loading,
  (val) => {
    if (skTimer) {
      window.clearTimeout(skTimer)
      skTimer = null
    }
    if (val) {
      skTimer = window.setTimeout(() => {
        showSkeleton.value = true
      }, 180)
    } else {
      showSkeleton.value = false
      everLoaded.value = true
    }
  },
  { immediate: true }
)

const columnDefs = computed<ColumnDef<TData>[]>(() =>
  props.columns.map((col) => ({
    id: col.key,
    accessorKey: col.key,
    header: col.label
  }))
)

const table = useVueTable({
  get data() {
    return props.data
  },
  get columns() {
    return columnDefs.value
  },
  getCoreRowModel: getCoreRowModel()
})

const totalPages = computed(() => Math.max(1, Math.ceil((props.total || 0) / Math.max(1, props.pageSize))))
const jumpInput = ref('')

const pageNumbers = computed<Array<number | '...'>>(() => {
  const cur = props.page
  const total = totalPages.value
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const out: Array<number | '...'> = [1]
  if (cur > 3) out.push('...')
  const start = Math.max(2, cur - 1)
  const end = Math.min(total - 1, cur + 1)
  for (let i = start; i <= end; i++) out.push(i)
  if (cur < total - 2) out.push('...')
  out.push(total)
  return out
})

function goPage(p: number) {
  const next = Math.min(Math.max(1, p), totalPages.value)
  if (next === props.page) return
  emit('update:page', next)
  emit('page-change', next)
}

function onSizeChange(size: number) {
  if (!Number.isFinite(size) || size <= 0) return
  emit('update:pageSize', size)
  emit('size-change', size)
  emit('update:page', 1)
  emit('page-change', 1)
}

function handleJump() {
  const num = parseInt(jumpInput.value, 10)
  jumpInput.value = ''
  if (!Number.isFinite(num)) return
  goPage(num)
}

function alignClass(align?: string) {
  if (align === 'center') return 'text-center'
  if (align === 'right') return 'text-right'
  return 'text-left'
}

function isFixedRight(col?: TableColumn<TData>) {
  if (!col) return false
  if (col.fixed === false) return false
  return col.fixed === 'right' || col.key === 'actions'
}
</script>

<template>
  <div ref="cardRef" :style="cardStyle" class="journal-card flex flex-col overflow-hidden">
    <!-- 可选一体化工具栏插槽：将搜索与筛选优雅嵌入主面板顶部，消灭双层卡片套娃 -->
    <div
      v-if="$slots.toolbar"
      class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line-hair bg-card-warm/70 px-5 py-3.5"
    >
      <slot name="toolbar" />
    </div>

    <div ref="scrollWrapRef" class="min-h-0 flex-1 overflow-auto">
      <table class="w-full border-collapse text-[13.5px]">
        <thead class="sticky top-0 z-20" style="background-color: var(--table-head-bg)">
          <tr class="border-b border-line-weak">
            <th
              v-for="(header, idx) in table.getFlatHeaders()"
              :key="header.id"
              :style="[
                { backgroundColor: 'var(--table-head-bg)' },
                columns[idx]?.width || columns[idx]?.minWidth
                  ? {
                      width: columns[idx]?.width,
                      minWidth: columns[idx]?.minWidth ?? columns[idx]?.width
                    }
                  : {}
              ]"
              class="px-5 py-3 text-[11.5px] font-semibold tracking-[0.04em] text-ink-3 whitespace-nowrap uppercase"
              :class="[alignClass(columns[idx]?.align), isFixedRight(columns[idx]) && 'j-table-fixed-right']"
            >
              <FlexRender :render="header.column.columnDef.header" :props="header.getContext()" />
            </th>
          </tr>
        </thead>

        <!-- 骨架屏 -->
        <tbody v-if="showSkeleton && !data.length">
          <tr v-for="n in 5" :key="n" class="border-b border-line-hair">
            <td v-for="col in columns" :key="col.key" class="px-5 py-4">
              <div class="relative h-4 w-3/4 overflow-hidden rounded-md bg-paper-elevated/80">
                <div
                  class="absolute inset-0 bg-gradient-to-r from-transparent via-card/70 to-transparent"
                  style="animation: shimmer-slide 1.4s infinite"
                />
              </div>
            </td>
          </tr>
        </tbody>

        <!-- 数据行（主题联动斑马纹 + 克制行悬停微亮 + 极细左侧主色指示线） -->
        <tbody v-else-if="data.length" class="divide-y divide-line-hair">
          <tr
            v-for="(row, rIdx) in table.getRowModel().rows"
            :key="String(row.original[rowKey] ?? row.id)"
            class="j-table-row table-row-fade group relative transition-colors duration-150"
            :style="{ animationDelay: `${Math.min(rIdx, 12) * 18}ms` }"
            :class="[
              highlightId !== null && String(row.original[rowKey]) === String(highlightId)
                ? 'j-table-row--highlight bg-accent-soft/65 ring-1 ring-inset ring-accent/30'
                : ''
            ]"
            @click="emit('row-click', row.original)"
          >
            <td
              v-for="(col, idx) in columns"
              :key="col.key"
              class="relative px-5 py-3.5 text-ink align-middle"
              :class="[alignClass(col.align), col.nowrap && 'whitespace-nowrap', isFixedRight(col) && 'j-table-fixed-right']"
            >
              <span
                v-if="idx === 0"
                class="pointer-events-none absolute top-2 bottom-2 left-0 w-[2.5px] scale-y-0 rounded-r-full bg-accent transition-transform duration-200 group-hover:scale-y-100"
              />
              <slot :name="`cell-${col.key}`" :row="row.original" :value="row.original[col.key]" :index="idx">
                <span
                  class="num-tabular block truncate text-[13px] text-ink-2"
                  :title="String(col.format ? col.format(row.original) : (row.original[col.key] ?? '')) || undefined"
                >
                  {{ col.format ? col.format(row.original) : (row.original[col.key] ?? '—') }}
                </span>
              </slot>
            </td>
          </tr>
        </tbody>

        <!-- 空态 -->
        <tbody v-else-if="everLoaded">
          <tr>
            <td :colspan="columns.length">
              <JEmpty :title="emptyTitle" :description="emptyDescription" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 极简高定分页栏 -->
    <div
      v-if="total > 0"
      class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line-hair bg-card-warm/65 px-5 py-3 text-xs text-ink-2"
    >
      <div class="flex flex-wrap items-center gap-3.5">
        <span class="num-tabular">
          共 <b class="font-semibold text-ink">{{ total }}</b> 条 · 第 {{ page }} / {{ totalPages }} 页
        </span>
        <div class="inline-flex items-center gap-1.5">
          <span class="text-ink-3">每页</span>
          <JPageSizeSelect
            :model-value="pageSize"
            :options="pageSizeOptions"
            @change="onSizeChange"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1">
        <JButton variant="secondary" size="xs" :disabled="page <= 1" title="跳到首页" @click="goPage(1)">
          <ChevronsLeft class="h-3.5 w-3.5" />
          <span class="hidden sm:inline">首页</span>
        </JButton>
        <JButton variant="secondary" size="xs" :disabled="page <= 1" title="上一页" @click="goPage(page - 1)">
          <ChevronLeft class="h-3.5 w-3.5" />
        </JButton>

        <template v-for="(item, i) in pageNumbers" :key="`${item}-${i}`">
          <span v-if="item === '...'" class="px-1.5 text-ink-3">…</span>
          <button
            v-else
            type="button"
            class="btn-spring num-tabular flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-all"
            :class="
              item === page
                ? 'border-accent bg-accent text-accent-fg shadow-xs'
                : 'border-transparent bg-transparent text-ink-2 hover:border-line-weak hover:bg-card hover:text-ink'
            "
            @click="goPage(item)"
          >
            {{ item }}
          </button>
        </template>

        <JButton variant="secondary" size="xs" :disabled="page >= totalPages" title="下一页" @click="goPage(page + 1)">
          <ChevronRight class="h-3.5 w-3.5" />
        </JButton>
        <JButton variant="secondary" size="xs" :disabled="page >= totalPages" title="跳到尾页" @click="goPage(totalPages)">
          <span class="hidden sm:inline">尾页</span>
          <ChevronsRight class="h-3.5 w-3.5" />
        </JButton>

        <form v-if="totalPages > 1" class="ml-1.5 hidden items-center gap-1.5 md:inline-flex" @submit.prevent="handleJump">
          <span class="text-ink-3">跳至</span>
          <input
            v-model="jumpInput"
            type="number"
            :min="1"
            :max="totalPages"
            placeholder="页码"
            class="num-tabular h-7 w-13 rounded-lg border border-line-weak bg-card px-2 text-center text-xs text-ink outline-none transition-colors [appearance:textfield] focus:border-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="submit"
            class="h-7 cursor-pointer rounded-lg border border-line-weak bg-card px-2 text-xs font-medium text-ink-2 transition-colors hover:border-accent/50 hover:text-accent"
          >
            跳转
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
