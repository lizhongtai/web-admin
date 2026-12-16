<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Sparkles, TrendingUp, BrainCircuit, RefreshCw } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JTabs from '@/components/ui/JTabs.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JButton from '@/components/ui/JButton.vue'
import JChart from '@/components/ui/JChart.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JHoloCard from '@/components/ui/JHoloCard.vue'
import JKnowledgeTree from '@/components/ui/JKnowledgeTree.vue'
import JDialog from '@/components/ui/JDialog.vue'
import { getStudentOptions } from '@/api/student'
import { getTeacherOptions } from '@/api/teacher'
import {
  getStudentReport,
  getStudentKnowledge,
  getTeacherReport,
  getTeacherStudents,
  getTenantReport,
  generateStudentReport
} from '@/api/report'
import { analyzeStudentWithAi, type AiStudentAnalysisResult } from '@/api/ai'
import { useThemeStore } from '@/stores/theme'
import { toStudentSelectOptions, toTeacherSelectOptions } from '@/utils/selectOptions'
import { toast } from '@/composables/useToast'

const themeStore = useThemeStore()
const queryClient = useQueryClient()
const tab = ref('student')
const studentId = ref<string | number | undefined>(undefined)
const teacherId = ref<string | number | undefined>(undefined)
const generating = ref(false)

/** 后端统一返回 0-100 百分数口径（例如 1 表示 1%，避免把 1% 误算成 100%） */
function toPct(val?: number | null): number {
  const n = Number(val ?? 0)
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, Math.round(n)))
}

function formatTrendDate(raw?: string): string {
  if (!raw) return ''
  const datePart = raw.includes('T') ? raw.split('T')[0] : raw
  return datePart.length > 5 ? datePart.slice(5, 10) : datePart
}

const { data: studentOpts } = useQuery({
  queryKey: ['options', 'students'],
  queryFn: () => getStudentOptions(),
  staleTime: 5 * 60_000
})
const { data: teacherOpts } = useQuery({
  queryKey: ['options', 'teachers'],
  queryFn: () => getTeacherOptions(),
  staleTime: 5 * 60_000
})

watch(
  studentOpts,
  (list) => {
    if (!studentId.value && list?.length) studentId.value = list[0].id
  },
  { immediate: true }
)
watch(
  teacherOpts,
  (list) => {
    if (!teacherId.value && list?.length) teacherId.value = list[0].id
  },
  { immediate: true }
)

const {
  data: studentReport,
  isLoading: loadingStudent,
  isFetching: fetchingStudent,
  refetch: refetchStudent
} = useQuery({
  queryKey: ['reports', 'student', studentId],
  enabled: computed(() => tab.value === 'student' && Boolean(studentId.value)),
  queryFn: () => getStudentReport(Number(studentId.value))
})

const {
  data: studentKnowledge,
  isFetching: fetchingKnowledge,
  refetch: refetchKnowledge
} = useQuery({
  queryKey: ['reports', 'student-knowledge', studentId],
  enabled: computed(() => tab.value === 'student' && Boolean(studentId.value)),
  queryFn: () => getStudentKnowledge(Number(studentId.value))
})

const {
  data: teacherReport,
  isLoading: loadingTeacher,
  isFetching: fetchingTeacher,
  refetch: refetchTeacher
} = useQuery({
  queryKey: ['reports', 'teacher', teacherId],
  enabled: computed(() => tab.value === 'teacher' && Boolean(teacherId.value)),
  queryFn: () => getTeacherReport(Number(teacherId.value))
})

const {
  data: teacherStudents,
  isFetching: fetchingTeacherStudents,
  refetch: refetchTeacherStudents
} = useQuery({
  queryKey: ['reports', 'teacher-students', teacherId],
  enabled: computed(() => tab.value === 'teacher' && Boolean(teacherId.value)),
  queryFn: () => getTeacherStudents(Number(teacherId.value))
})

const {
  data: tenantReport,
  isLoading: loadingTenant,
  isFetching: fetchingTenant,
  refetch: refetchTenant
} = useQuery({
  queryKey: ['reports', 'tenant'],
  enabled: computed(() => tab.value === 'tenant'),
  queryFn: () => getTenantReport()
})

const isFetching = computed(() => {
  if (tab.value === 'student') return fetchingStudent.value || fetchingKnowledge.value
  if (tab.value === 'teacher') return fetchingTeacher.value || fetchingTeacherStudents.value
  return fetchingTenant.value
})

async function handleRefresh() {
  if (tab.value === 'student') {
    if (studentId.value) {
      await Promise.all([refetchStudent(), refetchKnowledge()])
    }
  } else if (tab.value === 'teacher') {
    if (teacherId.value) {
      await Promise.all([refetchTeacher(), refetchTeacherStudents()])
    }
  } else {
    await refetchTenant()
  }
  toast.success('已刷新')
}

async function handleGenerate() {
  if (!studentId.value) return
  generating.value = true
  try {
    await generateStudentReport(Number(studentId.value))
    toast.success('学习报告已重新生成')
    refetchStudent()
    queryClient.invalidateQueries({ queryKey: ['reports', 'student-knowledge', studentId.value] })
    queryClient.invalidateQueries({ queryKey: ['reports', 'teacher'] })
    queryClient.invalidateQueries({ queryKey: ['reports', 'tenant'] })
  } finally {
    generating.value = false
  }
}

// AI 学情分析弹窗
const aiOpen = ref(false)
const aiLoading = ref(false)
const aiResult = ref<AiStudentAnalysisResult | null>(null)
const aiError = ref('')

const aiSummary = computed(() =>
  aiResult.value?.ai?.summary || aiResult.value?.summary || aiResult.value?.analysis || ''
)
const aiStudyLevel = computed(() =>
  aiResult.value?.ai?.studyLevel || aiResult.value?.studyLevel || '综合评估'
)
const aiHighlights = computed(() =>
  aiResult.value?.ai?.highlights?.length ? aiResult.value.ai.highlights : (aiResult.value?.highlights ?? [])
)
const aiRisks = computed(() =>
  aiResult.value?.ai?.risks?.length ? aiResult.value.ai.risks : (aiResult.value?.risks ?? [])
)
const aiSuggestions = computed(() =>
  aiResult.value?.ai?.actions?.length ? aiResult.value.ai.actions : (aiResult.value?.suggestions ?? [])
)
const aiCourseInsight = computed(() =>
  aiResult.value?.ai?.courseInsight || aiResult.value?.courseInsight || ''
)
const aiParentAdvice = computed(() =>
  aiResult.value?.ai?.parentAdvice || aiResult.value?.parentAdvice || ''
)
const aiMetrics = computed(() => aiResult.value?.metrics ?? null)
const aiCourses = computed(() => aiResult.value?.courses ?? [])

const selectedTeacherName = computed(() =>
  (teacherOpts.value ?? []).find((t) => String(t.id) === String(teacherId.value))?.realName || '授课教师'
)

const teacherHealthScore = computed(() => {
  const r = teacherReport.value
  if (!r) return 0
  return Math.round(toPct(r.attendanceRate) * 0.55 + toPct(r.homeworkSubmitRate) * 0.45)
})

const teacherChartOption = computed(() => {
  const r = teacherReport.value
  if (!r) return {}
  const isDark = themeStore.isDark
  const ink = isDark ? '#e8e0d2' : '#545049'
  const ink2 = isDark ? '#a59887' : '#70675b'
  const ink3 = isDark ? '#8c8376' : '#8c867c'
  const axisLineColor = isDark ? 'rgba(232,224,210,0.16)' : '#d6cfc2'
  const splitLineColor = isDark ? 'rgba(232,224,210,0.1)' : 'rgba(25,24,22,0.06)'
  const att = toPct(r.attendanceRate)
  const hw = toPct(r.homeworkSubmitRate)
  const focusRatio = r.studentCount > 0
    ? Math.max(0, Math.round((1 - (r.focusStudentNames?.length ?? 0) / r.studentCount) * 100))
    : 100
  const loadScore = Math.min(100, Math.round((r.courseTotal / Math.max(1, 20)) * 100))
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark ? '#221f1a' : '#fffdf8',
      borderColor: isDark ? 'rgba(232,224,210,0.22)' : 'rgba(58,52,44,0.2)',
      textStyle: { color: ink, fontSize: 12 }
    },
    grid: { left: 16, right: 20, top: 24, bottom: 20, containLabel: true },
    xAxis: {
      type: 'category',
      data: ['课堂出勤率', '作业提交率', '学员稳定度', '授课饱和度'],
      axisLine: { lineStyle: { color: axisLineColor } },
      axisLabel: { color: ink2, fontSize: 12 }
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { formatter: '{value}%', color: ink3, fontSize: 11 },
      splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } }
    },
    series: [
      {
        type: 'bar',
        barWidth: 34,
        data: [
          { value: att, itemStyle: { color: isDark ? '#5f9e7b' : '#386e51', borderRadius: [8, 8, 0, 0] } },
          { value: hw, itemStyle: { color: isDark ? '#e07a5f' : '#b8442c', borderRadius: [8, 8, 0, 0] } },
          { value: focusRatio, itemStyle: { color: isDark ? '#6f96c4' : '#3e6087', borderRadius: [8, 8, 0, 0] } },
          { value: loadScore, itemStyle: { color: isDark ? '#d9a441' : '#ad7a24', borderRadius: [8, 8, 0, 0] } }
        ],
        label: { show: true, position: 'top', formatter: '{c}%', color: ink, fontSize: 12, fontWeight: 700 }
      }
    ]
  }
})

const tenantCompletionRate = computed(() => {
  const r = tenantReport.value
  if (!r || !r.courseTotal) return 0
  return Math.min(100, Math.round((r.courseCompleted / r.courseTotal) * 100))
})

const tenantChartOption = computed(() => {
  const r = tenantReport.value
  if (!r) return {}
  const isDark = themeStore.isDark
  const ink = isDark ? '#e8e0d2' : '#545049'
  const ink2 = isDark ? '#a59887' : '#70675b'
  const ink3 = isDark ? '#8c8376' : '#8c867c'
  const axisLineColor = isDark ? 'rgba(232,224,210,0.16)' : '#d6cfc2'
  const splitLineColor = isDark ? 'rgba(232,224,210,0.1)' : 'rgba(25,24,22,0.06)'
  const att = toPct(r.attendanceRate)
  const comp = tenantCompletionRate.value
  const ratio = r.teacherCount > 0 ? Math.min(100, Math.round((r.studentCount / (r.teacherCount * 12)) * 100)) : 0
  const pending = Math.max(0, r.courseTotal - r.courseCompleted)
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark ? '#221f1a' : '#fffdf8',
      borderColor: isDark ? 'rgba(232,224,210,0.22)' : 'rgba(58,52,44,0.2)',
      textStyle: { color: ink, fontSize: 12 }
    },
    grid: { left: 16, right: 20, top: 24, bottom: 20, containLabel: true },
    xAxis: {
      type: 'category',
      data: ['整体出勤率', '排课完课率', '师资承载度'],
      axisLine: { lineStyle: { color: axisLineColor } },
      axisLabel: { color: ink2, fontSize: 12 }
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { formatter: '{value}%', color: ink3, fontSize: 11 },
      splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } }
    },
    series: [
      {
        type: 'bar',
        barWidth: 42,
        data: [
          { value: att, itemStyle: { color: isDark ? '#5f9e7b' : '#386e51', borderRadius: [10, 10, 0, 0] } },
          { value: comp, itemStyle: { color: isDark ? '#6f96c4' : '#3e6087', borderRadius: [10, 10, 0, 0] } },
          { value: ratio, itemStyle: { color: isDark ? '#e07a5f' : '#b8442c', borderRadius: [10, 10, 0, 0] } }
        ],
        label: { show: true, position: 'top', formatter: '{c}%', color: ink, fontSize: 12, fontWeight: 700 }
      }
    ],
    graphic: [
      {
        type: 'text',
        right: 16,
        top: 2,
        style: {
          text: `待授课次 ${pending} 节 · 师生比 1:${r.teacherCount > 0 ? (r.studentCount / r.teacherCount).toFixed(1) : '0'}`,
          fill: ink3,
          fontSize: 11
        }
      }
    ]
  }
})

async function handleAiAnalysis() {
  if (!studentId.value) return
  aiOpen.value = true
  aiLoading.value = true
  aiResult.value = null
  aiError.value = ''
  try {
    aiResult.value = await analyzeStudentWithAi({ studentId: Number(studentId.value), days: 30 })
  } catch (err) {
    aiError.value = (err as Error)?.message || 'AI 学情诊断暂时不可用，请稍后重试'
  } finally {
    aiLoading.value = false
  }
}

const selectedStudent = computed(() =>
  (studentOpts.value ?? []).find((s) => String(s.id) === String(studentId.value))
)

const studentGrade = computed(() => {
  const s = studentReport.value?.averageScore ?? 0
  if (s >= 92) return { badge: '星辉 · S', label: '优异标兵' }
  if (s >= 82) return { badge: '星辉 · A', label: '稳步领跑' }
  if (s >= 70) return { badge: '星辉 · B', label: '持续精进' }
  return { badge: '星辉 · 潜力', label: '厚积薄发' }
})

const knowledgeBranches = computed(() => {
  const r = studentReport.value
  if (!r) return []
  const attend = toPct(r.attendanceRate)
  const hwRate = r.homeworkAssigned > 0 ? Math.min(100, Math.round((r.homeworkSubmitted / r.homeworkAssigned) * 100)) : 0
  const avg = Math.min(100, Math.max(0, Math.round(r.averageScore ?? 0)))
  return [
    { label: '课堂出勤', score: attend },
    { label: '作业完成', score: hwRate },
    { label: '学业均分', score: avg }
  ]
})

const trendOption = computed(() => {
  const isDark = themeStore.isDark
  const ink2 = isDark ? '#a59887' : '#70675b'
  const line = isDark ? 'rgba(232,224,210,0.12)' : 'rgba(58,52,44,0.1)'
  const pts = studentReport.value?.trend ?? []

  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 16, right: 16, top: 24, bottom: 20, containLabel: true },
    xAxis: {
      type: 'category',
      data: pts.map((p) => formatTrendDate(p.date)),
      axisLine: { lineStyle: { color: line } },
      axisLabel: { color: ink2, fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { type: 'dashed', color: line } },
      axisLabel: { color: ink2, fontSize: 11 }
    },
    series: [
      {
        name: '出勤节数',
        type: 'line',
        smooth: true,
        data: pts.map((p) => p.attendanceCount),
        itemStyle: { color: isDark ? '#7fb08d' : '#517a5d' }
      },
      {
        name: '作业平均分',
        type: 'line',
        smooth: true,
        data: pts.map((p) => p.averageScore),
        itemStyle: { color: isDark ? '#e07a5f' : '#c7452a' }
      }
    ]
  }
})
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="学习成长报告" subtitle="按学员、教师、机构三维度统计出勤率、作业表现与知识掌握度">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JTabs
          v-model="tab"
          :items="[
            { value: 'student', label: '学员报告' },
            { value: 'teacher', label: '教师维度' },
            { value: 'tenant', label: '机构总览' }
          ]"
        />
      </template>
    </JPageHeader>

    <!-- 学员报告 -->
    <template v-if="tab === 'student'">
      <JCard :spotlight="false" class="stagger-2 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-xs font-bold text-ink-2">当前学员</span>
          <div class="w-60">
            <JSelect
              v-model="studentId"
              :options="toStudentSelectOptions(studentOpts)"
              searchable
              placeholder="选择学员"
            />
          </div>
          <span v-if="studentReport?.periodLabel" class="rounded-full border border-dashed border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
            周期：{{ studentReport.periodLabel }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <JButton size="sm" variant="soft" :disabled="!studentId" @click="handleAiAnalysis">
            <BrainCircuit class="h-3.5 w-3.5" />
            AI 学情诊断
          </JButton>
          <JButton size="sm" :loading="generating" :disabled="!studentId" @click="handleGenerate">
            <Sparkles class="h-3.5 w-3.5" />
            重新生成本期报告
          </JButton>
        </div>
      </JCard>

      <div v-if="loadingStudent" class="stagger-3 space-y-4">
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <JCard v-for="n in 4" :key="n"><div class="h-14 animate-pulse rounded-xl bg-paper-elevated" /></JCard>
        </div>
        <JCard><div class="h-56 animate-pulse rounded-xl bg-paper-elevated/80" /></JCard>
      </div>
      <div v-else-if="studentReport" class="stagger-3 space-y-5">
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <JCard>
            <div class="text-xs font-bold text-ink-2">已完成课时</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-ink">
              {{ studentReport.courseCompleted }} <span class="text-xs font-normal text-ink-3">/ {{ studentReport.courseTotal }}</span>
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">出勤率</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-green">
              {{ toPct(studentReport.attendanceRate) }}%
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">作业提交</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-blue">
              {{ studentReport.homeworkSubmitted }} <span class="text-xs font-normal text-ink-3">/ {{ studentReport.homeworkAssigned }}</span>
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">作业平均分</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-accent">
              {{ studentReport.averageScore ?? 0 }}
            </div>
          </JCard>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <JCard class="flex flex-col items-center justify-center lg:col-span-4">
            <div class="mb-2 text-xs font-bold text-ink-2">本期学习荣誉闪卡（移动鼠标倾斜）</div>
            <JHoloCard
              :title="selectedStudent?.realName || '优秀学员'"
              :code="selectedStudent?.studentNo || 'No. 027'"
              :subtitle="studentGrade.label"
              :badge="studentGrade.badge"
              metric-label="出勤 · 均分"
              :metric-value="`${toPct(studentReport.attendanceRate)}% / ${studentReport.averageScore ?? 0}`"
            />
          </JCard>
          <JCard tape class="lg:col-span-8">
            <div class="mb-2 flex items-center justify-between">
              <div class="font-serif text-base font-bold text-ink">学习掌握度生长树</div>
              <span class="text-xs text-ink-3">按当前周期出勤、作业与均分实时生长</span>
            </div>
            <JKnowledgeTree
              :root-label="selectedStudent?.realName || '成长图谱'"
              :branches="knowledgeBranches"
              :height="228"
            />
          </JCard>
        </div>

        <JCard v-if="studentKnowledge?.length">
          <div class="mb-2.5 text-sm font-bold text-ink">知识点掌握明细</div>
          <div class="flex flex-wrap gap-2">
            <JBadge
              v-for="k in studentKnowledge"
              :key="k.tagId ?? k.name"
              :tone="k.masteryScore >= 80 ? 'green' : k.masteryScore >= 50 ? 'yellow' : 'red'"
            >
              {{ k.name }} · {{ k.masteryScore }} 分
            </JBadge>
          </div>
        </JCard>

        <JCard tape>
          <div class="mb-3 flex items-center gap-2 font-serif text-base font-bold text-ink">
            <TrendingUp class="h-5 w-5 text-accent" />
            出勤与成绩趋势
          </div>
          <JChart :option="trendOption" height="260px" />
        </JCard>
      </div>
      <JEmpty v-else title="请选择一位学员查看报告" />
    </template>

    <!-- 教师维度 -->
    <template v-else-if="tab === 'teacher'">
      <JCard class="stagger-2 flex items-center gap-3 p-4">
        <div class="w-64">
          <JSelect
            v-model="teacherId"
            :options="toTeacherSelectOptions(teacherOpts)"
            searchable
            placeholder="选择老师"
          />
        </div>
      </JCard>

      <div v-if="loadingTeacher" class="stagger-3 space-y-4">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <JCard v-for="n in 4" :key="n"><div class="h-14 animate-pulse rounded-xl bg-paper-elevated" /></JCard>
        </div>
        <JCard><div class="h-56 animate-pulse rounded-xl bg-paper-elevated/80" /></JCard>
      </div>
      <div v-else-if="teacherReport" class="stagger-3 space-y-4">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <JCard>
            <div class="text-xs font-bold text-ink-2">授课总节数</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-ink">{{ teacherReport.courseTotal }}</div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">在教学员</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-blue">{{ teacherReport.studentCount }}</div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">课堂出勤率</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-green">
              {{ toPct(teacherReport.attendanceRate) }}%
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">作业提交率</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-accent">
              {{ toPct(teacherReport.homeworkSubmitRate) }}%
            </div>
          </JCard>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <JCard class="flex items-center justify-center lg:col-span-4">
            <JMasteryCard
              :title="selectedTeacherName"
              subtitle="近 30 天教学健康度"
              :badge="teacherHealthScore >= 90 ? '卓越 · S' : teacherHealthScore >= 80 ? '稳健 · A' : '关注 · B'"
              :caption="teacherHealthScore >= 90 ? '出勤与作业闭环双优' : '持续跟进课后巩固'"
              metric-label="出勤 · 作业"
              :metric-value="`${toPct(teacherReport.attendanceRate)}% / ${toPct(teacherReport.homeworkSubmitRate)}%`"
            />
          </JCard>
          <JCard tape class="lg:col-span-8">
            <div class="mb-2 flex items-center justify-between">
              <div class="font-serif text-base font-bold text-ink">教学效能多维评估</div>
              <span class="text-xs text-ink-3">基于出勤率、作业闭环与名下学员稳定度实时计算</span>
            </div>
            <JChart :option="teacherChartOption" height="236px" />
          </JCard>
        </div>

        <JCard v-if="teacherReport.focusStudentNames?.length">
          <div class="mb-2 text-xs font-bold text-ink-2">需重点关注学员</div>
          <div class="flex flex-wrap gap-2">
            <JBadge v-for="name in teacherReport.focusStudentNames" :key="name" tone="red">{{ name }}</JBadge>
          </div>
        </JCard>

        <JCard v-if="teacherStudents?.length">
          <div class="mb-3 text-sm font-bold text-ink">名下学员学情明细</div>
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="(stu, idx) in teacherStudents"
              :key="String(stu.studentId ?? idx)"
              class="rounded-xl border border-line-weak bg-paper/55 px-3.5 py-2.5 text-xs"
            >
              <div class="font-bold text-ink">{{ stu.studentName || `学员 #${stu.studentId}` }}</div>
              <div class="mt-1 flex items-center justify-between text-ink-2">
                <span>出勤 {{ toPct(Number(stu.attendanceRate ?? 0)) }}%</span>
                <span>均分 {{ stu.averageScore ?? '—' }}</span>
              </div>
            </div>
          </div>
        </JCard>
      </div>
      <JEmpty v-else title="请选择一位老师查看统计" />
    </template>

    <!-- 机构总览 -->
    <template v-else>
      <div v-if="loadingTenant" class="stagger-2 space-y-4">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <JCard v-for="n in 4" :key="n"><div class="h-14 animate-pulse rounded-xl bg-paper-elevated" /></JCard>
        </div>
        <JCard><div class="h-56 animate-pulse rounded-xl bg-paper-elevated/80" /></JCard>
      </div>
      <div v-else-if="tenantReport" class="stagger-2 space-y-4">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <JCard>
            <div class="text-xs font-bold text-ink-2">机构老师 / 学员</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-ink">
              {{ tenantReport.teacherCount }} <span class="text-sm font-normal text-ink-3">/ {{ tenantReport.studentCount }}</span>
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">已完课 / 总排课</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-blue">
              {{ tenantReport.courseCompleted }} <span class="text-sm font-normal text-ink-3">/ {{ tenantReport.courseTotal }}</span>
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">整体出勤率</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-green">
              {{ toPct(tenantReport.attendanceRate) }}%
            </div>
          </JCard>
          <JCard>
            <div class="text-xs font-bold text-ink-2">累计授课小时</div>
            <div class="num-tabular mt-2 font-serif text-3xl font-bold text-accent">{{ tenantReport.totalHours }}</div>
          </JCard>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <JCard class="flex items-center justify-center lg:col-span-4">
            <JMasteryCard
              title="机构运营总览"
              subtitle="教务交付健康度"
              :badge="toPct(tenantReport.attendanceRate) >= 90 ? '健康 · S' : '稳健 · A'"
              :caption="`完课率 ${tenantCompletionRate}% · 累计 ${tenantReport.totalHours}h`"
              metric-label="出勤 · 完课"
              :metric-value="`${toPct(tenantReport.attendanceRate)}% / ${tenantCompletionRate}%`"
            />
          </JCard>
          <JCard tape class="lg:col-span-8">
            <div class="mb-2 flex items-center justify-between">
              <div class="font-serif text-base font-bold text-ink">机构教务核心健康度</div>
              <span class="text-xs text-ink-3">实时汇总全机构出勤、完课推进与师资负荷</span>
            </div>
            <JChart :option="tenantChartOption" height="236px" />
          </JCard>
        </div>
      </div>
      <JEmpty v-else title="暂无机构统计数据" description="当前账号可能不具备机构级报表查看权限" />
    </template>

    <JDialog
      v-model:open="aiOpen"
      title="AI 深度学情诊断报告"
      :subtitle="selectedStudent ? `${selectedStudent.realName} · 综合考勤、作业、课时与课堂反馈多维研判` : '基于多维学习数据综合研判'"
      width="max-w-2xl"
    >
      <div v-if="aiLoading" class="space-y-4 py-4">
        <div class="flex items-center gap-3 rounded-2xl bg-paper/80 p-4">
          <div class="flex h-10 w-10 shrink-0 animate-pulse items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <BrainCircuit class="h-5 w-5" />
          </div>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="h-3 w-36 animate-pulse rounded-full bg-paper-elevated" />
            <div class="text-xs text-ink-3">正在交叉分析近 30 天考勤曲线、作业表现与薄弱点…</div>
          </div>
        </div>
        <div class="space-y-2.5 px-1">
          <div class="h-3 w-full animate-pulse rounded-full bg-paper-elevated" />
          <div class="h-3 w-11/12 animate-pulse rounded-full bg-paper-elevated" />
          <div class="h-3 w-3/4 animate-pulse rounded-full bg-paper-elevated" />
        </div>
      </div>

      <div v-else-if="aiResult" class="space-y-5 text-xs leading-relaxed">
        <!-- 柔光 AI 立体学情画像卡 -->
        <div class="relative overflow-hidden rounded-[22px] border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] p-5 dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]">
          <div class="relative mb-2.5 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-accent">
                <Sparkles class="h-3.5 w-3.5" /> 立体学情画像
              </span>
              <JBadge :tone="aiStudyLevel.includes('领跑') ? 'green' : aiStudyLevel.includes('关注') ? 'red' : 'blue'">
                {{ aiStudyLevel }}
              </JBadge>
            </div>
            <JBadge v-if="aiResult.ai?.elapsedMs" tone="neutral">
              耗时 {{ (aiResult.ai.elapsedMs / 1000).toFixed(1) }}s
            </JBadge>
          </div>
          <p class="relative whitespace-pre-wrap text-[13px] leading-6 text-ink">
            {{ aiSummary || '暂无分析结论' }}
          </p>

          <div v-if="aiMetrics" class="mt-4 grid grid-cols-2 gap-3 border-t border-line-hair pt-3.5 sm:grid-cols-4">
            <div>
              <div class="text-[10px] text-ink-3">课堂出勤率</div>
              <div class="num-tabular mt-0.5 text-base font-extrabold text-sk-green">
                {{ aiMetrics.attendanceRate != null ? `${toPct(aiMetrics.attendanceRate)}%` : '—' }}
              </div>
              <div class="text-[10px] text-ink-3">准时 {{ aiMetrics.attendanceOnTime ?? 0 }} / 总 {{ aiMetrics.attendanceTotal ?? 0 }}</div>
            </div>
            <div>
              <div class="text-[10px] text-ink-3">作业完成率</div>
              <div class="num-tabular mt-0.5 text-base font-extrabold text-sk-blue">
                {{ aiMetrics.homeworkRate != null ? `${toPct(aiMetrics.homeworkRate)}%` : '—' }}
              </div>
              <div class="text-[10px] text-ink-3">已交 {{ aiMetrics.homeworkDone ?? 0 }} / 共 {{ aiMetrics.homeworkTotal ?? 0 }}</div>
            </div>
            <div>
              <div class="text-[10px] text-ink-3">课时消耗进度</div>
              <div class="num-tabular mt-0.5 text-base font-extrabold text-ink">
                {{ aiMetrics.courseHoursRate != null ? `${aiMetrics.courseHoursRate}%` : '—' }}
              </div>
              <div class="text-[10px] text-ink-3">{{ aiMetrics.courseHoursUsed ?? 0 }} / {{ aiMetrics.courseHoursTotal ?? 0 }} 节</div>
            </div>
            <div>
              <div class="text-[10px] text-ink-3">当前剩余课时</div>
              <div class="num-tabular mt-0.5 text-base font-extrabold text-accent">
                {{ aiResult.student?.remainingHours ?? aiMetrics.remainingHours ?? 0 }} 节
              </div>
              <div class="text-[10px] text-ink-3">在读 {{ aiMetrics.courseCount ?? aiCourses.length }} 门课程</div>
            </div>
          </div>
        </div>

        <!-- 学习亮点与风险双栏 -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <section v-if="aiHighlights.length" class="space-y-2">
            <div class="sheet-section-head"><span>学习亮点与优势</span></div>
            <div class="space-y-2 rounded-2xl border-l-[3px] border-l-sk-green bg-sk-green-face/55 px-4 py-3">
              <div v-for="(h, i) in aiHighlights" :key="i" class="flex items-start gap-2 text-ink">
                <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sk-green" />
                <span>{{ h }}</span>
              </div>
            </div>
          </section>

          <section v-if="aiRisks.length" class="space-y-2">
            <div class="sheet-section-head"><span>需重点关注风险</span></div>
            <div class="space-y-2 rounded-2xl border-l-[3px] border-l-sk-red bg-sk-red-face/55 px-4 py-3">
              <div v-for="(r, i) in aiRisks" :key="i" class="flex items-start gap-2 text-ink">
                <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sk-red" />
                <span>{{ r }}</span>
              </div>
            </div>
          </section>
        </div>

        <!-- 在读课程进度与续费点评 -->
        <section v-if="aiCourses.length || aiCourseInsight" class="space-y-2.5">
          <div class="sheet-section-head"><span>各科课时进度与续费节奏</span></div>
          <div class="space-y-3 rounded-2xl border border-line-hair bg-paper/45 p-4">
            <div v-if="aiCourses.length" class="space-y-2.5">
              <div v-for="c in aiCourses" :key="c.courseId" class="space-y-1">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-semibold text-ink">
                    {{ c.name }} <span v-if="c.subject" class="font-normal text-ink-3">· {{ c.subject }}</span>
                  </span>
                  <span class="num-tabular font-semibold" :class="c.low ? 'text-sk-red' : 'text-ink-2'">
                    已用 {{ c.used }}/{{ c.total }} 节 · 剩 {{ c.remaining }} 节
                  </span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
                  <div
                    class="h-full rounded-full transition-all"
                    :class="c.low ? 'bg-sk-red' : 'bg-sk-blue'"
                    :style="{ width: `${Math.min(100, Math.max(4, c.percent))}%` }"
                  />
                </div>
              </div>
            </div>
            <p v-if="aiCourseInsight" class="text-xs leading-relaxed text-ink-2">{{ aiCourseInsight }}</p>
          </div>
        </section>

        <!-- 分阶段可执行教学建议 -->
        <section v-if="aiSuggestions.length" class="space-y-2.5">
          <div class="sheet-section-head"><span>分阶段可执行教学建议</span></div>
          <div class="space-y-2 rounded-2xl border-l-[3px] border-l-sk-blue bg-sk-blue-face/55 px-4 py-3">
            <div
              v-for="(s, i) in aiSuggestions"
              :key="i"
              class="flex items-start gap-2.5 text-ink"
            >
              <span class="num-tabular flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sk-blue/15 text-[10px] font-bold text-sk-blue">
                {{ i + 1 }}
              </span>
              <span>{{ s }}</span>
            </div>
          </div>
        </section>

        <!-- 家校沟通建议 -->
        <section v-if="aiParentAdvice" class="space-y-2">
          <div class="sheet-section-head"><span>家校沟通与家长配合建议</span></div>
          <div class="rounded-2xl border border-amber-500/20 bg-amber-500/8 px-4 py-3 text-ink leading-relaxed">
            {{ aiParentAdvice }}
          </div>
        </section>
      </div>

      <JEmpty v-else compact :title="aiError || '未生成分析结果'" description="可点击下方按钮重新触发诊断" />
      <template #footer>
        <JButton variant="secondary" @click="aiOpen = false">关闭</JButton>
        <JButton :loading="aiLoading" @click="handleAiAnalysis">
          <Sparkles class="h-3.5 w-3.5" /> 重新诊断
        </JButton>
      </template>
    </JDialog>
  </div>
</template>
