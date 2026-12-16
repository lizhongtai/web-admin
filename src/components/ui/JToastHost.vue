<script setup lang="ts">
/**
 * 全局通知与高定确认宿主
 * - 右上角通知已升级为「疾冲 Toast（Dash Toast，Motion Prompt #1-271）」Canvas 2D 作画特效；
 * - 确认弹窗支持 slide / shred / default 三模式；
 * - 底部挂载 #1-228 引线撤销条。
 */
import { computed, ref } from 'vue'
import { AlertTriangle, LogOut } from 'lucide-vue-next'
import { toasts, removeToast, confirmState, resolveConfirm } from '@/composables/useToast'
import DashToastCanvas from './DashToastCanvas.vue'
import JButton from './JButton.vue'
import JHoldConfirmButton from './JHoldConfirmButton.vue'
import JFuseUndoBar from './JFuseUndoBar.vue'
import JShredder from './JShredder.vue'
import JSlideConfirm from './JSlideConfirm.vue'

const shredderRef = ref<InstanceType<typeof JShredder> | null>(null)
const shredding = ref(false)

/** 最新提示置顶排列 */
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
</script>

<template>
  <Teleport to="body">
    <!-- 右上角 #1-271 疾冲 Toast 队列 -->
    <div
      v-if="displayToasts.length"
      class="pointer-events-none fixed top-18 right-5 z-[120] flex flex-col items-end gap-2.5"
    >
      <DashToastCanvas
        v-for="item in displayToasts"
        :key="item.id"
        :item="item"
        @dismiss="removeToast"
      />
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
