<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MorphIcon } from 'morphicons/vue'
import { Eye, EyeOff } from 'lucide'
import { ArrowRight, AlertCircle, User, Lock, Sparkles, CalendarDays, ShieldCheck } from 'lucide-vue-next'
import AnimatedCharacters from './components/AnimatedCharacters.vue'
import ThemeSwitcher from '@/components/ThemeSwitcher.vue'
import JButton from '@/components/ui/JButton.vue'
import JCheckbox from '@/components/ui/JCheckbox.vue'
import LiquidGlass from '@/components/ui/LiquidGlass.vue'
import SparrowsWireCanvas from '@/components/SparrowsWireCanvas.vue'
import AnalogClockBadge from '@/components/AnalogClockBadge.vue'
import { useUserStore } from '@/stores/user'
import { toast } from '@/composables/useToast'

const REMEMBER_KEY = 'teacherhub_remember_account'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const savedAccount = localStorage.getItem(REMEMBER_KEY) || ''
const form = reactive({
  account: savedAccount,
  password: ''
})

const remember = ref(Boolean(savedAccount))
const isTyping = ref(false)
const showPassword = ref(false)
const loading = ref(false)
const loginError = ref('')
const errors = reactive({ account: '', password: '' })

/* 实时本地时间与问候语（与 #1-163 实时指针时钟同步） */
const nowTick = ref(new Date())
let clockTimer = 0

onMounted(() => {
  clockTimer = window.setInterval(() => {
    nowTick.value = new Date()
  }, 1000)
})

onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer)
})

const liveTimeShort = computed(() => {
  const d = nowTick.value
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
})

const greetingText = computed(() => {
  const h = nowTick.value.getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return '早安'
  if (h < 14) return '午安'
  if (h < 18) return '下午好'
  return '晚上好'
})

function validateField(field: 'account' | 'password') {
  if (field === 'account') {
    errors.account = form.account.trim() ? '' : '请输入手机号或用户名'
  } else {
    errors.password = form.password ? '' : '请输入登录密码'
  }
}

async function submit() {
  validateField('account')
  validateField('password')
  if (errors.account || errors.password) return

  loading.value = true
  loginError.value = ''
  try {
    await userStore.login(form.account.trim(), form.password)
    if (remember.value) {
      localStorage.setItem(REMEMBER_KEY, form.account.trim())
    } else {
      localStorage.removeItem(REMEMBER_KEY)
    }
    // 欢迎提示由主布局 BasicLayout 通过 userStore.consumeWelcome() 统一弹出一次，避免重复弹窗
    const rawRedirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const isSafeRedirect =
      rawRedirect.startsWith('/') &&
      !rawRedirect.startsWith('//') &&
      !/^\/(login|403|404|500|503)(\/|\?|#|$)/.test(rawRedirect)
    await router.replace(isSafeRedirect ? rawRedirect : '/dashboard')
  } catch (err: unknown) {
    loginError.value = err instanceof Error ? err.message : '登录失败，请检查账号或密码'
  } finally {
    loading.value = false
  }
}

function onForgot() {
  toast.info('请联系机构管理员重置登录密码')
}

function onSignup() {
  toast.info('新教师账号由机构管理员在「用户管理」中统一开通')
}
</script>

<template>
  <div class="login-shell">
    <!-- 左栏：严格冻结的紫色展示舞台与小人组件（AnimatedCharacters / EyeBall / Pupil 一字未动） -->
    <section class="login-shell__showcase" aria-hidden="true">
      <div class="showcase__grid" />
      <div class="showcase__glow showcase__glow--1" />
      <div class="showcase__glow showcase__glow--2" />
      <div class="deco deco--1" />
      <div class="deco deco--2" />

      <div class="showcase__brand">
        <span class="showcase__logo">
          <img src="/logo.png" alt="GLT · TeacherHub" class="showcase__logo-img" />
        </span>
        <span class="showcase__name">GLT · TeacherHub</span>
      </div>

      <div class="showcase__stage">
        <AnimatedCharacters
          :is-typing="isTyping"
          :show-password="showPassword"
          :password-length="form.password.length"
        />
      </div>
    </section>

    <!-- 右栏：双舱一体静奢画室工作台（头部品牌+实时钟表与下方无接缝麻雀窗登录主体上下呼应） -->
    <section class="login-studio journal-paper-bg relative flex min-h-screen flex-1 flex-col justify-between overflow-x-clip px-6 py-6 sm:px-10 sm:py-7">
      <!-- 柔光衔接层 -->
      <div class="login-studio__glow pointer-events-none absolute inset-0" aria-hidden="true" />

      <!-- 顶部轻盈状态条 + 液态玻璃主题切换（z-40 确保色温弹窗永远处于最顶层） -->
      <header class="relative z-40 flex items-center justify-between">
        <div class="inline-flex items-center gap-2 rounded-full border border-line-weak/75 bg-card/70 px-3 py-1 text-[11.5px] font-medium text-ink-2 backdrop-blur-md">
          <span class="relative flex h-2 w-2">
            <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span>教务云已就绪</span>
          <span class="h-2.5 w-px bg-line-weak" />
          <span class="font-mono text-[10.5px] text-ink-3">v2.0</span>
        </div>

        <LiquidGlass interactive class="rounded-full px-1.5 py-1">
          <ThemeSwitcher />
        </LiquidGlass>
      </header>

      <!-- 中央视觉核心：宽阔优雅的 472px 双舱一体画室卡 -->
      <main class="relative z-10 mx-auto my-auto flex w-full max-w-[472px] flex-col py-4">
        <!-- 上沿独立编排：猫头鹰 Logo + 衬线主标 + 温润实时时计徽章 -->
        <div class="stagger-1 mb-5 flex items-center justify-between gap-4 px-1">
          <div class="flex min-w-0 items-center gap-3.5">
            <img
              src="/logo.png"
              alt="TeacherHub"
              class="h-12 w-12 shrink-0 object-contain drop-shadow-[0_5px_12px_rgba(25,24,22,0.18)]"
            />
            <div class="min-w-0">
              <h1 class="truncate font-serif text-[26px] leading-tight font-bold tracking-[-0.025em] text-ink">
                欢迎回到工作台
              </h1>
              <p class="mt-0.5 truncate text-[12.5px] text-ink-3">
                GLT · TeacherHub 教务协同平台
              </p>
            </div>
          </div>

          <!-- 实时 #1-163 指针时钟温润徽章 -->
          <div
            class="login-clock-pill flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-1.5"
            :title="`${greetingText}，当前时间 ${liveTimeShort}`"
          >
            <div class="text-right leading-tight">
              <div class="font-mono text-[13.5px] font-semibold tracking-wide text-ink tabular-nums">
                {{ liveTimeShort }}
              </div>
              <div class="mt-0.5 text-[10.5px] text-ink-3">
                {{ greetingText }}
              </div>
            </div>
            <AnalogClockBadge :size="44" />
          </div>
        </div>

        <!-- 主体：唯一一块双舱无接缝磨砂纸卡（上半天窗画幅柔和渐变融入下半表单桌面，无硬线割裂） -->
        <div class="login-vessel stagger-2 overflow-hidden rounded-[28px]">
          <!-- 上舱：#2-137 电线上的麻雀天窗（透明底 + 底部羽化自然过渡到表单区） -->
          <div class="login-vessel__sky relative px-4 pt-3">
            <SparrowsWireCanvas :transparent="true" />
          </div>

          <!-- 下舱：无缝衔接的表单桌面 -->
          <div class="px-6 pt-2 pb-6 sm:px-8 sm:pb-7">
            <form class="space-y-4" @submit.prevent="submit">
              <!-- 账号 -->
              <div class="space-y-1.5">
                <label for="account" class="block text-[12.5px] font-medium text-ink-2">
                  账号
                </label>
                <div
                  class="group flex h-12 items-center rounded-2xl border px-3.5 transition-all duration-200"
                  :class="
                    errors.account
                      ? 'animate-shake border-sk-red/80 bg-sk-red-face/30 ring-[3px] ring-sk-red/12'
                      : 'border-line-weak/85 bg-paper/65 hover:border-line focus-within:border-accent/65 focus-within:bg-card focus-within:ring-[3.5px] focus-within:ring-accent/12'
                  "
                >
                  <User class="mr-2.5 h-4 w-4 shrink-0 text-ink-3 transition-colors group-focus-within:text-accent" />
                  <input
                    id="account"
                    v-model="form.account"
                    type="text"
                    autocomplete="username"
                    placeholder="请输入手机号或用户名"
                    class="h-full w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-3/70"
                    @focus="isTyping = true"
                    @blur="isTyping = false; validateField('account')"
                  />
                </div>
                <p v-if="errors.account" class="flex items-center gap-1 text-xs font-medium text-sk-red">
                  <AlertCircle class="h-3.5 w-3.5" />
                  {{ errors.account }}
                </p>
              </div>

              <!-- 密码（严格保留原版 MorphIcon 眼睛形变图标） -->
              <div class="space-y-1.5">
                <label for="password" class="block text-[12.5px] font-medium text-ink-2">
                  密码
                </label>
                <div
                  class="group flex h-12 items-center rounded-2xl border px-3.5 transition-all duration-200"
                  :class="
                    errors.password
                      ? 'animate-shake border-sk-red/80 bg-sk-red-face/30 ring-[3px] ring-sk-red/12'
                      : 'border-line-weak/85 bg-paper/65 hover:border-line focus-within:border-accent/65 focus-within:bg-card focus-within:ring-[3.5px] focus-within:ring-accent/12'
                  "
                >
                  <Lock class="mr-2.5 h-4 w-4 shrink-0 text-ink-3 transition-colors group-focus-within:text-accent" />
                  <input
                    id="password"
                    v-model="form.password"
                    :type="showPassword ? 'text' : 'password'"
                    autocomplete="current-password"
                    placeholder="请输入登录密码"
                    class="h-full w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-3/70"
                    @blur="validateField('password')"
                  />
                  <button
                    type="button"
                    class="btn-spring ml-1.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-paper-elevated hover:text-ink"
                    aria-label="切换密码可见性"
                    :aria-pressed="showPassword"
                    @click="showPassword = !showPassword"
                  >
                    <MorphIcon :icon="showPassword ? EyeOff : Eye" :size="20" reduced-motion="user" />
                  </button>
                </div>
                <p v-if="errors.password" class="flex items-center gap-1 text-xs font-medium text-sk-red">
                  <AlertCircle class="h-3.5 w-3.5" />
                  {{ errors.password }}
                </p>
              </div>

              <div class="flex items-center justify-between pt-0.5 text-xs">
                <JCheckbox v-model="remember" label="记住账号" />
                <button
                  type="button"
                  class="cursor-pointer font-medium text-ink-2 transition-colors hover:text-accent"
                  @click="onForgot"
                >
                  忘记密码？
                </button>
              </div>

              <Transition name="dialog-pop">
                <div
                  v-if="loginError"
                  class="flex items-center gap-2 rounded-xl border border-sk-red/25 bg-sk-red-face px-3.5 py-2.5 text-xs font-medium text-sk-red"
                >
                  <AlertCircle class="h-4 w-4 shrink-0" />
                  <span>{{ loginError }}</span>
                </div>
              </Transition>

              <!-- 严格保留 JButton 全部现有动效 -->
              <div class="pt-1">
                <JButton
                  type="submit"
                  size="lg"
                  :loading="loading"
                  class="group h-12.5 w-full rounded-2xl text-[14.5px] font-semibold shadow-[0_12px_28px_-10px_rgba(25,24,22,0.3)]"
                >
                  <span>{{ loading ? '正在进入工作台…' : '进入工作台' }}</span>
                  <ArrowRight
                    v-if="!loading"
                    class="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  />
                </JButton>
              </div>
            </form>

            <!-- 卡片底部温和引导行 -->
            <div class="mt-5 flex items-center justify-center gap-1.5 text-xs text-ink-3">
              <span>还没有教师账号？</span>
              <button
                type="button"
                class="cursor-pointer font-semibold text-accent transition-opacity hover:opacity-80"
                @click="onSignup"
              >
                联系机构管理员开通 ›
              </button>
            </div>
          </div>
        </div>
      </main>

      <!-- 底部能力标签与版权备案收口 -->
      <footer class="relative z-10 flex flex-col items-center gap-2 text-[11.5px] text-ink-3">
        <div class="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
          <span class="inline-flex items-center gap-1.5">
            <CalendarDays class="h-3.5 w-3.5 text-[#9b7a40] dark:text-[#dfc38d]" />
            智能排课
          </span>
          <span class="h-1 w-1 rounded-full bg-line" />
          <span class="inline-flex items-center gap-1.5">
            <Sparkles class="h-3.5 w-3.5 text-[#9b7a40] dark:text-[#dfc38d]" />
            AI 教学助教
          </span>
          <span class="h-1 w-1 rounded-full bg-line" />
          <span class="inline-flex items-center gap-1.5">
            <ShieldCheck class="h-3.5 w-3.5 text-[#9b7a40] dark:text-[#dfc38d]" />
            多端实时同步
          </span>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-ink-3/80">
          <span>© 2026 格物致新信息技术工作室</span>
          <span class="h-2.5 w-px bg-line-weak" aria-hidden="true" />
          <a
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            class="transition-colors hover:text-ink-2 hover:underline"
          >
            苏ICP备2026098847号
          </a>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped lang="scss">
.login-shell {
  display: flex;
  min-height: 100vh;
  width: 100%;
  overflow: hidden;
}

.login-studio__glow {
  background:
    radial-gradient(580px circle at 0% 45%, rgba(124, 92, 255, 0.075), transparent 58%),
    radial-gradient(540px circle at 92% 14%, rgba(208, 178, 122, 0.14), transparent 56%),
    radial-gradient(460px circle at 80% 92%, rgba(184, 68, 44, 0.055), transparent 58%);
}

.login-clock-pill {
  background: color-mix(in srgb, var(--card, #fffdf9) 74%, transparent);
  border: 1px solid color-mix(in srgb, var(--line-weak, rgba(25, 24, 22, 0.08)) 90%, rgba(255, 255, 255, 0.6));
  backdrop-filter: blur(14px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 8px 20px -12px rgba(25, 24, 22, 0.14);
}

:global(.dark) .login-clock-pill {
  background: rgba(30, 29, 26, 0.72);
  border-color: rgba(255, 255, 255, 0.09);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.login-vessel {
  background: color-mix(in srgb, var(--card, #fffdf9) 88%, transparent);
  backdrop-filter: blur(24px) saturate(1.5);
  -webkit-backdrop-filter: blur(24px) saturate(1.5);
  border: 1px solid color-mix(in srgb, var(--line-weak, rgba(25, 24, 22, 0.09)) 85%, rgba(255, 255, 255, 0.65));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.88),
    0 28px 60px -24px rgba(25, 24, 22, 0.16),
    0 6px 18px -6px rgba(25, 24, 22, 0.06);
}

:global(.dark) .login-vessel {
  background: rgba(28, 27, 24, 0.84);
  border-color: rgba(255, 255, 255, 0.09);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 28px 60px -22px rgba(0, 0, 0, 0.56);
}

/* 麻雀天窗：柔和晨光渐变自然融入下方表单表面，无硬分割线 */
.login-vessel__sky {
  background: linear-gradient(
    180deg,
    rgba(247, 241, 228, 0.55) 0%,
    rgba(247, 241, 228, 0.18) 72%,
    transparent 100%
  );
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 78%, transparent 100%);
}

:global(.dark) .login-vessel__sky {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.03) 0%,
    rgba(255, 255, 255, 0.01) 72%,
    transparent 100%
  );
}

/* ====== 左栏冻结区：与原版 L601-728 保持像素级一致，不改动小人及其舞台 ====== */
.login-shell__showcase {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 52%;
  min-width: 560px;
  padding: 40px 48px;
  overflow: hidden;
  color: #fff;
  background: linear-gradient(140deg, #171238 0%, #2b1d68 48%, #4c2d9e 100%);
  user-select: none;
}

@media (max-width: 1024px) {
  .login-shell__showcase {
    display: none;
  }
}

.showcase__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  background-size: 36px 36px;
  pointer-events: none;
}

.showcase__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  pointer-events: none;

  &--1 {
    top: -120px;
    left: -80px;
    width: 380px;
    height: 380px;
    background: rgba(124, 92, 255, 0.35);
  }

  &--2 {
    right: -100px;
    bottom: -120px;
    width: 420px;
    height: 420px;
    background: rgba(255, 155, 107, 0.22);
  }
}

.deco {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  animation: th-float 7s ease-in-out infinite;
  pointer-events: none;

  &--1 {
    top: 18%;
    right: 16%;
    width: 72px;
    height: 72px;
  }

  &--2 {
    bottom: 24%;
    left: 10%;
    width: 44px;
    height: 44px;
    animation-delay: -2.8s;
  }
}

@keyframes th-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-14px); }
}

.showcase__brand {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
}

.showcase__logo {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 4px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(8px);
}

.showcase__logo-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.showcase__name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.4px;
}

.showcase__stage {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  height: 500px;
}
</style>
