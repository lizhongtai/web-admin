<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  TitleComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'
import { useThemeStore } from '@/stores/theme'

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  TitleComponent,
  CanvasRenderer
])

const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption
    height?: string
  }>(),
  {
    height: '280px'
  }
)

const containerRef = ref<HTMLElement | null>(null)
const themeStore = useThemeStore()
let chart: echarts.ECharts | null = null
let ro: ResizeObserver | null = null

function renderChart() {
  if (!containerRef.value) return
  if (!chart) {
    chart = echarts.init(containerRef.value)
  }
  chart.setOption(props.option, true)
}

onMounted(() => {
  renderChart()
  if (containerRef.value) {
    ro = new ResizeObserver(() => chart?.resize())
    ro.observe(containerRef.value)
  }
})

watch(
  () => [props.option, themeStore.isDark, themeStore.paperTone],
  () => {
    renderChart()
  },
  { deep: true }
)

onBeforeUnmount(() => {
  ro?.disconnect()
  ro = null
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="containerRef" class="w-full" :style="{ height }" />
</template>
