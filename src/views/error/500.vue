<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RefreshCw, Home, ArrowLeft, AlertTriangle } from 'lucide-vue-next'
import ErrorStage from '@/components/ui/ErrorStage.vue'
import JButton from '@/components/ui/JButton.vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const retrying = ref(false)
const statusCode = computed(() => String(route.query.code || '500'))
const errorMsg = computed(() => String(route.query.msg || '服务器在处理请求时遇到了意外异常'))
const targetPath = computed(() => {
  const f = String(route.query.from || '/dashboard')
  return f.startsWith('/') && !f.startsWith('/500') ? f : '/dashboard'
})

async function handleRetry() {
  retrying.value = true
  try {
    await userStore.loadProfile({ silent: true })
    router.replace(targetPath.value)
  } catch {
    // 留在当前页继续提示
  } finally {
    retrying.value = false
  }
}
</script>

<template>
  <ErrorStage
    :code="statusCode"
    badge="服务异常 · SERVER ERROR"
    title="服务器齿轮暂时卡住了"
    description="后端服务返回了内部错误，你的数据是安全的。请稍等片刻后点击重试，或检查后端控制台日志。"
    tone="red"
  >
    <template #illustration>
      <div class="relative flex h-48 w-full max-w-md items-center justify-center select-none">
        <svg viewBox="0 0 420 190" class="h-full w-full overflow-visible" fill="none">
          <!-- 上升的蒸汽云 -->
          <g class="err500-steam-1 text-ink-3/30">
            <circle cx="212" cy="34" r="9" fill="currentColor" />
            <circle cx="226" cy="24" r="6" fill="currentColor" />
          </g>
          <g class="err500-steam-2 text-rose-400/25">
            <circle cx="192" cy="28" r="7" fill="currentColor" />
          </g>

          <!-- 左侧大齿轮（顺时针旋转） -->
          <g transform="translate(152, 108)">
            <g class="err500-gear-cw">
              <circle r="38" class="fill-card-warm stroke-ink" stroke-width="3" />
              <circle r="14" class="fill-paper stroke-ink" stroke-width="2.5" />
              <g class="fill-ink">
                <rect x="-5" y="-47" width="10" height="12" rx="3" />
                <rect x="-5" y="35" width="10" height="12" rx="3" />
                <rect x="-47" y="-5" width="12" height="10" rx="3" />
                <rect x="35" y="-5" width="12" height="10" rx="3" />
                <rect x="-5" y="-47" width="10" height="12" rx="3" transform="rotate(45)" />
                <rect x="-5" y="35" width="10" height="12" rx="3" transform="rotate(45)" />
                <rect x="-47" y="-5" width="12" height="10" rx="3" transform="rotate(45)" />
                <rect x="35" y="-5" width="12" height="10" rx="3" transform="rotate(45)" />
              </g>
            </g>
          </g>

          <!-- 右上告警核心齿轮（轻微抖动卡顿感） -->
          <g transform="translate(230, 78)">
            <g class="err500-gear-jam">
              <circle r="29" class="fill-rose-500/15 stroke-rose-500" stroke-width="3" />
              <circle r="10" class="fill-card stroke-rose-500" stroke-width="2.5" />
              <g class="fill-rose-500">
                <rect x="-4" y="-37" width="8" height="10" rx="2.5" />
                <rect x="-4" y="27" width="8" height="10" rx="2.5" />
                <rect x="-37" y="-4" width="10" height="8" rx="2.5" />
                <rect x="27" y="-4" width="10" height="8" rx="2.5" />
                <rect x="-4" y="-37" width="8" height="10" rx="2.5" transform="rotate(45)" />
                <rect x="-4" y="27" width="8" height="10" rx="2.5" transform="rotate(45)" />
              </g>
              <text x="0" y="5" text-anchor="middle" class="fill-rose-600 font-mono text-sm font-black">!</text>
            </g>
          </g>

          <!-- 右下小齿轮（逆时针旋转） -->
          <g transform="translate(268, 132)">
            <g class="err500-gear-ccw">
              <circle r="22" class="fill-card-warm stroke-ink-2" stroke-width="2.5" />
              <circle r="7" class="fill-paper stroke-ink-2" stroke-width="2" />
              <g class="fill-ink-2">
                <rect x="-3.5" y="-29" width="7" height="8" rx="2" />
                <rect x="-3.5" y="21" width="7" height="8" rx="2" />
                <rect x="-29" y="-3.5" width="8" height="7" rx="2" />
                <rect x="21" y="-3.5" width="8" height="7" rx="2" />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </template>

    <template #extra>
      <div class="mx-auto flex max-w-md items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/8 px-4 py-3 text-left text-xs text-rose-700 dark:text-rose-300">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="min-w-0">
          <div class="font-bold">异常摘要</div>
          <div class="mt-0.5 break-all text-ink-2">{{ errorMsg }}</div>
        </div>
      </div>
    </template>

    <template #actions>
      <JButton variant="secondary" @click="router.back()">
        <ArrowLeft class="h-4 w-4" />
        返回上一页
      </JButton>
      <JButton :loading="retrying" @click="handleRetry">
        <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': retrying }" />
        重试加载
      </JButton>
      <JButton variant="soft" @click="router.replace('/dashboard')">
        <Home class="h-4 w-4" />
        回到首页
      </JButton>
    </template>
  </ErrorStage>
</template>

<style scoped>
.err500-gear-cw {
  animation: errGearCW 10s linear infinite;
}
.err500-gear-ccw {
  animation: errGearCCW 7s linear infinite;
}
.err500-gear-jam {
  animation: errGearJam 1.8s ease-in-out infinite;
}
.err500-steam-1 {
  animation: errSteam 2.6s ease-out infinite;
}
.err500-steam-2 {
  animation: errSteam 2.6s ease-out 1.1s infinite;
}

@keyframes errGearCW {
  to {
    transform: rotate(360deg);
  }
}
@keyframes errGearCCW {
  to {
    transform: rotate(-360deg);
  }
}
@keyframes errGearJam {
  0%, 100% {
    transform: rotate(0deg);
  }
  20% {
    transform: rotate(14deg);
  }
  30% {
    transform: rotate(9deg);
  }
  45% {
    transform: rotate(18deg);
  }
  65% {
    transform: rotate(-6deg);
  }
}
@keyframes errSteam {
  0% {
    opacity: 0;
    transform: translateY(10px) scale(0.7);
  }
  40% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    transform: translateY(-22px) scale(1.25);
  }
}
</style>
