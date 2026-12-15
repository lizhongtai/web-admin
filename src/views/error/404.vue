<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Compass, Home, Calendar, BookOpen, Users } from 'lucide-vue-next'
import ErrorStage from '@/components/ui/ErrorStage.vue'
import JButton from '@/components/ui/JButton.vue'

const router = useRouter()
const route = useRoute()

const quickLinks = [
  { label: '数据概览', path: '/dashboard', icon: Home },
  { label: '排课管理', path: '/schedules', icon: Calendar },
  { label: '作业管理', path: '/homework', icon: BookOpen },
  { label: '学生名册', path: '/students', icon: Users }
]
</script>

<template>
  <ErrorStage
    code="404"
    badge="航线偏离 · NOT FOUND"
    title="这页笔记好像飞出了书桌"
    description="你访问的页面地址不存在、已更名或被移除了。可以从下方快速回到常用工作台。"
    tone="accent"
  >
    <template #illustration>
      <div class="relative flex h-48 w-full max-w-md items-center justify-center select-none">
        <svg viewBox="0 0 420 190" class="h-full w-full overflow-visible" fill="none">
          <!-- 轨道虚线航迹 -->
          <path
            d="M36 146 C 96 178, 152 24, 212 96 C 268 162, 336 16, 388 54"
            stroke="currentColor"
            stroke-opacity="0.22"
            stroke-width="2"
            stroke-dasharray="6 7"
            class="err404-dash text-accent"
          />

          <!-- 闪烁星点 -->
          <g class="err404-twinkle-1 text-sk-yellow-bright">
            <path d="M62 42 L65 50 L73 53 L65 56 L62 64 L59 56 L51 53 L59 50 Z" fill="currentColor" />
          </g>
          <g class="err404-twinkle-2 text-accent">
            <circle cx="358" cy="134" r="4" fill="currentColor" fill-opacity="0.6" />
            <circle cx="94" cy="136" r="3" fill="currentColor" fill-opacity="0.4" />
          </g>
          <g class="err404-twinkle-3 text-sk-green">
            <path d="M332 28 L334 34 L340 36 L334 38 L332 44 L330 38 L324 36 L330 34 Z" fill="currentColor" />
          </g>

          <!-- 左侧动态数字 4 -->
          <g class="err404-float-l">
            <text
              x="76"
              y="134"
              class="fill-ink font-serif text-[92px] font-black"
              letter-spacing="-4"
            >4</text>
          </g>

          <!-- 中间旋转指南针雷达 0 -->
          <g transform="translate(210, 96)">
            <circle r="48" class="stroke-accent/25" stroke-width="2" stroke-dasharray="5 5" />
            <g class="err404-spin-slow">
              <circle r="40" class="fill-card-warm stroke-accent" stroke-width="3.5" />
              <line x1="0" y1="-34" x2="0" y2="-26" class="stroke-accent" stroke-width="2.5" stroke-linecap="round" />
              <line x1="0" y1="26" x2="0" y2="34" class="stroke-ink-3" stroke-width="2" stroke-linecap="round" />
              <line x1="-34" y1="0" x2="-26" y2="0" class="stroke-ink-3" stroke-width="2" stroke-linecap="round" />
              <line x1="26" y1="0" x2="34" y2="0" class="stroke-ink-3" stroke-width="2" stroke-linecap="round" />
            </g>
            <!-- 摇摆指南针指针 -->
            <g class="err404-needle">
              <polygon points="0,-24 7,0 0,6 -7,0" class="fill-accent" />
              <polygon points="0,24 7,0 0,-6 -7,0" class="fill-ink-3/50" />
              <circle r="4.5" class="fill-card stroke-ink" stroke-width="2" />
            </g>
          </g>

          <!-- 右侧动态数字 4 -->
          <g class="err404-float-r">
            <text
              x="290"
              y="134"
              class="fill-ink font-serif text-[92px] font-black"
              letter-spacing="-4"
            >4</text>
          </g>

          <!-- 飞行的折纸飞机 -->
          <g class="err404-plane">
            <polygon points="364,46 396,34 380,64 374,52" class="fill-accent" />
            <polygon points="374,52 396,34 380,64" class="fill-accent/70" />
          </g>
        </svg>
      </div>
    </template>

    <template #extra>
      <div class="mx-auto max-w-md space-y-3">
        <div
          v-if="route.fullPath && route.fullPath !== '/404'"
          class="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line-weak bg-paper/70 px-3 py-1.5 font-mono text-[11px] text-ink-3"
        >
          <Compass class="h-3.5 w-3.5 shrink-0 text-accent" />
          <span class="truncate">请求路径：{{ route.query.from || route.fullPath }}</span>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-2">
          <button
            v-for="item in quickLinks"
            :key="item.path"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-weak bg-paper/80 px-3 py-1.5 text-xs font-medium text-ink-2 transition hover:-translate-y-0.5 hover:border-accent/50 hover:bg-accent-soft hover:text-accent"
            @click="router.push(item.path)"
          >
            <component :is="item.icon" class="h-3.5 w-3.5" />
            {{ item.label }}
          </button>
        </div>
      </div>
    </template>

    <template #actions>
      <JButton variant="secondary" @click="router.back()">
        <ArrowLeft class="h-4 w-4" />
        返回上一页
      </JButton>
      <JButton @click="router.replace('/dashboard')">
        <Home class="h-4 w-4" />
        回到工作台首页
      </JButton>
    </template>
  </ErrorStage>
</template>

<style scoped>
.err404-dash {
  animation: errDashFlow 18s linear infinite;
}
.err404-spin-slow {
  animation: errSpin 24s linear infinite;
  transform-origin: 0 0;
}
.err404-needle {
  animation: errNeedleSearch 4.2s ease-in-out infinite;
  transform-origin: 0 0;
}
.err404-float-l {
  animation: errBob 3.6s ease-in-out infinite;
}
.err404-float-r {
  animation: errBob 3.6s ease-in-out 0.9s infinite;
}
.err404-plane {
  animation: errPlaneHover 3.2s ease-in-out infinite;
}
.err404-twinkle-1 {
  animation: errTwinkle 2.6s ease-in-out infinite;
}
.err404-twinkle-2 {
  animation: errTwinkle 3.2s ease-in-out 0.6s infinite;
}
.err404-twinkle-3 {
  animation: errTwinkle 2.9s ease-in-out 1.2s infinite;
}

@keyframes errDashFlow {
  to {
    stroke-dashoffset: -130;
  }
}
@keyframes errSpin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes errNeedleSearch {
  0%, 100% {
    transform: rotate(-28deg);
  }
  35% {
    transform: rotate(42deg);
  }
  65% {
    transform: rotate(-12deg);
  }
}
@keyframes errBob {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8px);
  }
}
@keyframes errPlaneHover {
  0%, 100% {
    transform: translate(0, 0) rotate(0deg);
  }
  50% {
    transform: translate(6px, -9px) rotate(-6deg);
  }
}
@keyframes errTwinkle {
  0%, 100% {
    opacity: 0.25;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.1);
  }
}
</style>
