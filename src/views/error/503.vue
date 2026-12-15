<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RefreshCw, WifiOff, LogIn, Terminal } from 'lucide-vue-next'
import ErrorStage from '@/components/ui/ErrorStage.vue'
import JButton from '@/components/ui/JButton.vue'
import { useUserStore } from '@/stores/user'
import { queryClient } from '@/lib/queryClient'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const checking = ref(false)
const countdown = ref(5)
const lastCheckTip = ref('')
const autoRetry = ref(true)

const statusCode = computed(() => String(route.query.code || '503'))
const targetPath = computed(() => {
  const f = String(route.query.from || '/dashboard')
  return f.startsWith('/') && !f.startsWith('/503') ? f : '/dashboard'
})

let timer: number | null = null

async function retryConnect() {
  if (checking.value) return
  checking.value = true
  lastCheckTip.value = '正在尝试连接后端服务…'
  try {
    await userStore.loadProfile({ silent: true })
    lastCheckTip.value = '后端服务已恢复连接，正在返回页面…'
    router.replace(targetPath.value)
  } catch {
    countdown.value = 5
    lastCheckTip.value = `尚未检测到后端响应（${new Date().toLocaleTimeString('zh-CN', { hour12: false })}）`
  } finally {
    checking.value = false
  }
}

onMounted(() => {
  timer = window.setInterval(() => {
    if (!autoRetry.value || checking.value) return
    countdown.value -= 1
    if (countdown.value <= 0) {
      retryConnect()
    }
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
})

function goLogin() {
  userStore.clearProfileError()
  queryClient.clear()
  router.replace('/login')
}
</script>

<template>
  <ErrorStage
    :code="statusCode"
    badge="服务未连接 · BACKEND OFFLINE"
    title="后端服务好像还没启动"
    description="管理后台暂时无法与 web-api 取得联系，这并不是账号没有权限。请确认后端服务已启动，系统将自动重连。"
    tone="amber"
  >
    <template #illustration>
      <div class="relative flex h-48 w-full max-w-md items-center justify-center select-none">
        <svg viewBox="0 0 420 190" class="h-full w-full overflow-visible" fill="none">
          <!-- 心跳监测波形背景 -->
          <path
            d="M24 148 L120 148 L142 122 L160 166 L178 134 L196 148 L396 148"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="err503-wave text-amber-500/45"
          />

          <!-- 左侧插头（轻晃） -->
          <g class="err503-plug-l">
            <path d="M22 86 C 68 86, 86 86, 128 86" class="stroke-ink" stroke-width="6" stroke-linecap="round" />
            <rect x="124" y="64" width="44" height="44" rx="11" class="fill-card-warm stroke-ink" stroke-width="3" />
            <line x1="168" y1="76" x2="188" y2="76" class="stroke-amber-600" stroke-width="4.5" stroke-linecap="round" />
            <line x1="168" y1="96" x2="188" y2="96" class="stroke-amber-600" stroke-width="4.5" stroke-linecap="round" />
            <circle cx="144" cy="86" r="5" class="fill-amber-500" />
          </g>

          <!-- 中央闪烁电火花 -->
          <g class="err503-spark" transform="translate(210, 86)">
            <path d="M-2 -24 L5 -8 L-5 -8 L3 10" class="stroke-amber-500" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="-12" cy="-16" r="2.5" class="fill-orange-400" />
            <circle cx="14" cy="-12" r="2" class="fill-amber-400" />
            <circle cx="10" cy="18" r="2.5" class="fill-rose-400" />
          </g>

          <!-- 右侧插座（轻晃） -->
          <g class="err503-plug-r">
            <path d="M292 86 C 334 86, 352 86, 398 86" class="stroke-ink" stroke-width="6" stroke-linecap="round" />
            <rect x="252" y="64" width="44" height="44" rx="11" class="fill-card-warm stroke-ink" stroke-width="3" />
            <line x1="252" y1="76" x2="240" y2="76" class="stroke-ink-3" stroke-width="4" stroke-linecap="round" />
            <line x1="252" y1="96" x2="240" y2="96" class="stroke-ink-3" stroke-width="4" stroke-linecap="round" />
            <circle cx="274" cy="86" r="5" class="fill-rose-500/80" />
          </g>
        </svg>
      </div>
    </template>

    <template #extra>
      <div class="mx-auto max-w-lg rounded-2xl border border-amber-500/25 bg-amber-500/8 p-4 text-left text-xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
            <Terminal class="h-4 w-4 shrink-0" />
            <span>连接诊断与自动重连</span>
          </div>
          <label class="flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-2">
            <input v-model="autoRetry" type="checkbox" class="accent-amber-600" />
            <span>{{ autoRetry ? `${countdown}s 后自动重连` : '已暂停自动重连' }}</span>
          </label>
        </div>
        <ul class="mt-2.5 space-y-1 text-ink-2">
          <li>1. 请检查本地或服务器上的 <code class="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] text-ink">web-api</code> 服务进程是否已启动（默认端口 5001）。</li>
          <li>2. 启动完成后无需手动刷新，点击下方按钮或等待倒计时结束即可自动回到原页面。</li>
        </ul>
        <div v-if="lastCheckTip" class="mt-2.5 flex items-center gap-1.5 border-t border-amber-500/15 pt-2 text-[11px] text-ink-3">
          <WifiOff class="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
          <span>{{ lastCheckTip }}</span>
        </div>
      </div>
    </template>

    <template #actions>
      <JButton :loading="checking" @click="retryConnect">
        <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': checking }" />
        {{ checking ? '正在重连…' : '立即重连检测' }}
      </JButton>
      <JButton variant="secondary" @click="goLogin">
        <LogIn class="h-4 w-4" />
        返回登录页
      </JButton>
    </template>
  </ErrorStage>
</template>

<style scoped>
.err503-plug-l {
  animation: errPlugLeft 2.8s ease-in-out infinite;
}
.err503-plug-r {
  animation: errPlugRight 2.8s ease-in-out infinite;
}
.err503-spark {
  animation: errSparkPulse 1.4s ease-in-out infinite;
  transform-origin: 210px 86px;
}
.err503-wave {
  stroke-dasharray: 460;
  stroke-dashoffset: 460;
  animation: errHeartbeat 3.2s linear infinite;
}

@keyframes errPlugLeft {
  0%, 100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(-8px) rotate(-1.5deg);
  }
}
@keyframes errPlugRight {
  0%, 100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(8px) rotate(1.5deg);
  }
}
@keyframes errSparkPulse {
  0%, 100% {
    opacity: 0.25;
    transform: translate(210px, 86px) scale(0.82);
  }
  45% {
    opacity: 1;
    transform: translate(210px, 86px) scale(1.15);
  }
  60% {
    opacity: 0.4;
    transform: translate(210px, 86px) scale(0.95);
  }
}
@keyframes errHeartbeat {
  0% {
    stroke-dashoffset: 460;
    opacity: 0.3;
  }
  50% {
    stroke-dashoffset: 0;
    opacity: 0.9;
  }
  100% {
    stroke-dashoffset: -460;
    opacity: 0.2;
  }
}
</style>
