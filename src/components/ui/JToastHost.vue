<script setup lang="ts">
/**
 * #1-236 叠放提示展开（Toast stack fan-out）—— 支持多行自动换行防截断版
 *
 * - 宽 376px（移动端自适应 calc(100vw-32px)）、最小高 56px、圆角 18px，左侧 5px 语义色条随内容自适应拉满；
 * - 文本支持 whitespace-pre-wrap + break-words 自动换行，彻底解决长报错被 truncate 截断的问题；
 * - 叠放态：最新一条自然撑开高度完整可读，后两条轻错层微缩预览；悬停时展开为自适应间距列表，多行互不重叠；
 * - 确认弹窗支持 slide / shred / default 三模式，消息正文同样支持自动换行。
 */
import { computed, ref } from 'vue'
import { CheckCircle2, AlertTriangle, XCircle, Info, X, LogOut } from 'lucide-vue-next'
import { toasts, removeToast, confirmState, resolveConfirm } from '@/composables/useToast'
import JButton from './JButton.vue'
import JHoldConfirmButton from './JHoldConfirmButton.vue'
import JFuseUndoBar from './JFuseUndoBar.vue'
import JShredder from './JShredder.vue'
import JSlideConfirm from './JSlideConfirm.vue'

const expanded = ref(false)
const shredderRef = ref<InstanceType<typeof JShredder> | null>(null)
const shredding = ref(false)

/** 最新提示置顶，便于叠放与自适应高度展开 */
const displayToasts = computed(() => [...toasts].reverse())

const confirmMode = computed(() => {
  if (confirmState.value.options.mode) return confirmState.value.options.mode
  return confirmState.value.options.danger ? 'shred' : 'default'
})

function handleDangerConfirm() {
  if (shredding.value) return
  if (shredderRef.value) {
    shredding.value = true
    shredderRef.value.startShred()
  } else {
    resolveConfirm(true)
  }
}

function onShredDone() {
  shredding.value = false
  resolveConfirm(true)
}

function onSlideConfirm() {
  shredding.value = false
  resolveConfirm(true)
}

function handleCancelConfirm() {
  shredding.value = false
  resolveConfirm(false)
}

const iconMap = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  info: Info
}

const barMap = {
  success: 'bg-sk-green',
  warning: 'bg-sk-yellow-bright',
  error: 'bg-sk-red',
  info: 'bg-sk-blue'
}

const iconBoxMap = {
  success: 'bg-sk-green text-white',
  warning: 'bg-sk-yellow-bright text-ink',
  error: 'bg-sk-red text-white',
  info: 'bg-sk-blue text-white'
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="displayToasts.length"
      class="pointer-events-none fixed top-18 right-5 z-[120] w-[376px] max-w-[calc(100vw-32px)]"
      @mouseenter="expanded = true"
      @mouseleave="expanded = false"
    >
      <TransitionGroup
        name="list-stagger"
        tag="div"
        class="relative flex flex-col"
        :class="expanded ? 'gap-2.5' : ''"
        :style="!expanded && displayToasts.length > 1 ? { paddingBottom: `${Math.min(2, displayToasts.length - 1) * 10}px` } : undefined"
      >
        <div
          v-for="(item, idx) in displayToasts"
          :key="item.id"
          class="flex min-h-[56px] items-stretch overflow-hidden rounded-[18px] border border-line bg-card/95 shadow-md backdrop-blur-md transition-all duration-350"
          :class="[
            expanded || idx === 0
              ? 'pointer-events-auto relative'
              : 'pointer-events-none absolute inset-x-0 top-0 max-h-[56px]'
          ]"
          style="transition-timing-function: var(--ease-spring); transform-origin: top center"
          :style="
            expanded
              ? {
                  zIndex: 40 - idx,
                  transform: 'translateY(0px) scale(1)',
                  opacity: 1
                }
              : idx === 0
                ? {
                    zIndex: 40,
                    transform: 'translateY(0px) scale(1)',
                    opacity: 1
                  }
                : {
                    zIndex: 40 - idx,
                    transform: `translateY(${Math.min(2, idx) * 10}px) scale(${1 - Math.min(2, idx) * 0.05})`,
                    opacity: idx > 2 ? 0 : 0.92
                  }
          "
        >
          <!-- 5px 左侧语义色条（随多行内容自动拉满高度） -->
          <span class="w-[5px] shrink-0 self-stretch" :class="barMap[item.type]" />

          <div class="flex min-w-0 flex-1 items-start gap-3 py-3 pr-2.5 pl-3">
            <!-- 30px 彩色图标方块 -->
            <span
              class="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg shadow-xs"
              :class="iconBoxMap[item.type]"
            >
              <component :is="iconMap[item.type]" class="h-4 w-4" />
            </span>

            <!-- 正文：自动换行防截断 -->
            <span
              class="min-w-0 flex-1 self-center text-[12.5px] font-semibold leading-relaxed whitespace-pre-wrap break-words text-ink"
            >
              {{ item.message }}
            </span>

            <button
              type="button"
              class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-sk-red-face hover:text-sk-red"
              @click="removeToast(item.id)"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </TransitionGroup>
    </div>

    <!-- 全局静奢高定确认框 -->
    <Transition name="fade-backdrop">
      <div
        v-if="confirmState.open"
        class="fixed inset-0 z-[130] flex items-center justify-center bg-[#141311]/55 p-4 backdrop-blur-[6px]"
        @mousedown.self="!shredding && handleCancelConfirm()"
      >
        <div
          class="animate-pop relative w-full max-w-[420px] overflow-hidden rounded-[22px] border border-line bg-card p-6 shadow-lg"
        >
          <!-- 顶部香槟金极细高定饰线 -->
          <div
            class="pointer-events-none absolute top-0 right-0 left-0 h-[2px]"
            style="background: linear-gradient(90deg, transparent, var(--lux-gold, #c9a96e), transparent)"
          />

          <div class="flex items-start gap-3.5">
            <div
              class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
              :class="
                confirmMode === 'shred'
                  ? 'border-sk-red/30 bg-sk-red-face text-sk-red'
                  : confirmMode === 'slide'
                    ? 'border-line-strong bg-[#181715] text-[#e2c997]'
                    : 'border-sk-yellow/40 bg-sk-yellow-face text-sk-yellow'
              "
            >
              <LogOut v-if="confirmMode === 'slide'" class="h-4.5 w-4.5" />
              <AlertTriangle v-else class="h-4.5 w-4.5" />
            </div>
            <div class="min-w-0 flex-1">
              <div
                v-if="confirmMode === 'slide'"
                class="mb-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase"
              >
                SESSION · SLIDE TO CONFIRM
              </div>
              <h3 class="font-serif text-[17px] font-bold tracking-tight text-ink">
                {{ confirmState.options.title }}
              </h3>
              <p class="mt-1.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words text-ink-2">
                {{ confirmState.options.message }}
              </p>
            </div>
          </div>

          <!-- 模式 A：#1-155 滑动确认（退出登录专用，无碎纸机） -->
          <div v-if="confirmMode === 'slide'" class="mt-6">
            <JSlideConfirm
              :hint="confirmState.options.slideHint || '向右滑动以退出登录'"
              :done-text="confirmState.options.slideDoneText || '已安全退出 ✓'"
              @confirming="shredding = true"
              @confirm="onSlideConfirm"
            />
            <div class="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                class="cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:bg-paper-elevated hover:text-ink"
                @click="handleCancelConfirm"
              >
                {{ confirmState.options.cancelText || '暂不退出' }}
              </button>
              <span class="h-3 w-px bg-line-weak" />
              <button
                type="button"
                class="cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium text-sk-red/85 transition-colors hover:bg-sk-red-face hover:text-sk-red"
                @click="onSlideConfirm"
              >
                直接确认
              </button>
            </div>
          </div>

          <!-- 模式 B：#1-144 碎纸机删除 + #1-106 长按确认（危险删除专用） -->
          <template v-else-if="confirmMode === 'shred'">
            <div class="mt-4">
              <JShredder
                ref="shredderRef"
                :file-name="confirmState.options.title || '危险删除记录'"
                tag="DEL"
                @done="onShredDone"
              />
            </div>
            <div class="mt-5 flex items-start justify-end gap-2.5">
              <JButton variant="secondary" size="sm" :disabled="shredding" @click="handleCancelConfirm">
                {{ confirmState.options.cancelText }}
              </JButton>
              <JHoldConfirmButton
                :label="shredding ? '正在粉碎…' : `按住${confirmState.options.confirmText || '确认'}`"
                :disabled="shredding"
                @confirm="handleDangerConfirm"
              />
            </div>
          </template>

          <!-- 模式 C：标准确认 -->
          <div v-else class="mt-5 flex items-start justify-end gap-2.5">
            <JButton variant="secondary" size="sm" @click="handleCancelConfirm">
              {{ confirmState.options.cancelText }}
            </JButton>
            <JButton variant="primary" size="sm" @click="resolveConfirm(true)">
              {{ confirmState.options.confirmText }}
            </JButton>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- #1-228 底部引线撤销条 -->
  <JFuseUndoBar />
</template>
