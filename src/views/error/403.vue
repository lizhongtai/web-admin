<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft, Home, LogOut } from 'lucide-vue-next'
import ErrorStage from '@/components/ui/ErrorStage.vue'
import JButton from '@/components/ui/JButton.vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()

async function switchAccount() {
  await userStore.logout()
  router.replace('/login')
}
</script>

<template>
  <ErrorStage
    code="403"
    badge="访问受限 · FORBIDDEN"
    title="当前账号暂无该页面权限"
    description="你的角色暂未分配此菜单的访问权限。如需开通，请联系机构管理员在「系统 → 角色管理」中勾选对应菜单。"
    tone="blue"
  >
    <template #illustration>
      <div class="relative flex h-48 w-full max-w-md items-center justify-center select-none">
        <svg viewBox="0 0 420 190" class="h-full w-full overflow-visible" fill="none">
          <!-- 脉冲防护波纹 -->
          <circle cx="210" cy="96" r="56" class="err403-ring-1 stroke-sky-500/35" stroke-width="2" />
          <circle cx="210" cy="96" r="76" class="err403-ring-2 stroke-indigo-500/20" stroke-width="1.5" stroke-dasharray="6 6" />

          <!-- 悬浮盾牌与锁 -->
          <g class="err403-shield">
            <path
              d="M210 34 L264 56 V98 C264 132 238 152 210 164 C182 152 156 132 156 98 V56 Z"
              class="fill-card-warm stroke-sky-600"
              stroke-width="3.5"
              stroke-linejoin="round"
            />
            <path
              d="M210 46 L252 63 V96 C252 123 231 140 210 150 C189 140 168 123 168 96 V63 Z"
              class="fill-sky-500/10"
            />
            <!-- 锁扣 -->
            <path
              d="M196 92 V82 C196 74.3 202.3 68 210 68 C217.7 68 224 74.3 224 82 V92"
              class="stroke-ink"
              stroke-width="4"
              stroke-linecap="round"
            />
            <!-- 锁体 -->
            <rect x="188" y="92" width="44" height="34" rx="9" class="fill-sky-600" />
            <circle cx="210" cy="107" r="4" class="fill-white" />
            <rect x="208.5" y="109" width="3" height="8" rx="1.5" class="fill-white" />
          </g>
        </svg>
      </div>
    </template>

    <template #actions>
      <JButton variant="secondary" @click="router.back()">
        <ArrowLeft class="h-4 w-4" />
        返回上一页
      </JButton>
      <JButton @click="router.replace('/dashboard')">
        <Home class="h-4 w-4" />
        回到首页
      </JButton>
      <JButton variant="ghost" @click="switchAccount">
        <LogOut class="h-4 w-4" />
        切换账号
      </JButton>
    </template>
  </ErrorStage>
</template>

<style scoped>
.err403-shield {
  animation: errShieldFloat 3.4s ease-in-out infinite;
}
.err403-ring-1 {
  animation: errPulseRing 3s ease-out infinite;
  transform-origin: 210px 96px;
}
.err403-ring-2 {
  animation: errSpinSlow 20s linear infinite;
  transform-origin: 210px 96px;
}

@keyframes errShieldFloat {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-7px);
  }
}
@keyframes errPulseRing {
  0% {
    transform: scale(0.92);
    opacity: 0.7;
  }
  70% {
    transform: scale(1.18);
    opacity: 0;
  }
  100% {
    transform: scale(1.18);
    opacity: 0;
  }
}
@keyframes errSpinSlow {
  to {
    transform: rotate(360deg);
  }
}
</style>
