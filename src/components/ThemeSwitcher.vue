<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { MorphIcon } from 'morphicons/vue'
import { Moon, Palette, Sun, SwatchBook } from 'lucide'
import { Check, RefreshCw } from 'lucide-vue-next'
import { PAPER_TONES, useThemeStore } from '@/stores/theme'

defineOptions({ name: 'ThemeSwitcher' })

const themeStore = useThemeStore()
const paletteOpen = ref(false)
const shuffling = ref(false)
const shuffleSpin = ref(0)
const rootRef = ref<HTMLElement | null>(null)

/** #1-246 配色生成：4 色块收成圆并在 40% 处切换下一套纸张色温 + 图标转 180° */
function shuffleTone() {
  if (shuffling.value) return
  shuffling.value = true
  shuffleSpin.value += 180
  const idx = PAPER_TONES.findIndex((t) => t.value === themeStore.paperTone)
  const next = PAPER_TONES[(idx + 1) % PAPER_TONES.length]
  window.setTimeout(() => {
    themeStore.setPaperTone(next.value)
  }, 300)
  window.setTimeout(() => {
    shuffling.value = false
  }, 760)
}

function onDocClick(e: MouseEvent) {
  if (!rootRef.value?.contains(e.target as Node)) {
    paletteOpen.value = false
  }
}

onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))
</script>

<template>
  <div ref="rootRef" class="relative flex items-center gap-1">
    <!-- 保留右上角图标 1：调色板形变（Palette ↔ SwatchBook）切换手账纸张色温 -->
    <button
      type="button"
      class="btn-spring flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent"
      :class="paletteOpen && 'bg-accent-soft text-accent'"
      aria-label="切换手账纸张色温"
      :aria-pressed="paletteOpen"
      @click="paletteOpen = !paletteOpen"
    >
      <MorphIcon :icon="paletteOpen ? SwatchBook : Palette" :size="20" reduced-motion="user" />
    </button>

    <Transition name="dialog-pop">
      <div
        v-if="paletteOpen"
        class="absolute top-11 right-0 z-50 w-68 rounded-2xl border border-line bg-card p-2 shadow-lg"
      >
        <div class="flex items-center justify-between border-b border-line-hair px-2.5 pb-2 pt-1">
          <div>
            <div class="text-xs font-bold text-ink">手账纸张色温</div>
            <div class="mt-0.5 text-[11px] text-ink-3">一键轮换或任选纸张色温</div>
          </div>
          <!-- #1-246 配色生成刷新键 -->
          <button
            type="button"
            title="轮换下一套手账色温"
            class="btn-spring flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-fg shadow-xs"
            @click="shuffleTone"
          >
            <RefreshCw
              class="h-3.5 w-3.5 transition-transform duration-600"
              :style="{ transform: `rotate(${shuffleSpin}deg)` }"
            />
          </button>
        </div>

        <!-- #1-246 四色块收圆弹开色条 -->
        <div
          class="my-2 flex items-center gap-1 rounded-xl bg-paper-elevated p-1.5 transition-transform duration-300"
          :class="shuffling && 'scale-[0.965]'"
        >
          <button
            v-for="item in PAPER_TONES"
            :key="`bar-${item.value}`"
            type="button"
            class="h-7 flex-1 cursor-pointer transition-all duration-350"
            style="transition-timing-function: cubic-bezier(0.34, 1.7, 0.64, 1)"
            :style="{
              backgroundColor: item.accent,
              borderRadius: shuffling ? '999px' : '8px',
              transform: shuffling ? 'scale(0.66)' : 'scale(1)'
            }"
            :title="item.label"
            @click="themeStore.setPaperTone(item.value)"
          />
        </div>
        <div class="mt-1.5 space-y-1">
          <button
            v-for="item in PAPER_TONES"
            :key="item.value"
            type="button"
            class="btn-spring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-paper-elevated"
            :class="themeStore.paperTone === item.value && 'bg-accent-soft'"
            @click="themeStore.setPaperTone(item.value); paletteOpen = false"
          >
            <span
              class="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line shadow-xs"
              :style="{ backgroundColor: item.swatch }"
            >
              <span class="h-2.5 w-2.5 rounded-full" :style="{ backgroundColor: item.accent }" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-xs font-bold text-ink">{{ item.label }}</span>
              <span class="block truncate text-[11px] text-ink-3">{{ item.hint }}</span>
            </span>
            <Check v-if="themeStore.paperTone === item.value" class="h-4 w-4 shrink-0 text-accent" />
          </button>
        </div>
      </div>
    </Transition>

    <!-- 保留右上角图标 2：明暗形变（Sun ↔ Moon）+ 圆形光波扩散切换 -->
    <button
      type="button"
      class="btn-spring flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent"
      :aria-label="themeStore.isDark ? '切换到浅色手账' : '切换到暗色书桌'"
      :aria-pressed="themeStore.isDark"
      @click="(e: MouseEvent) => themeStore.toggle({ x: e.clientX, y: e.clientY })"
    >
      <MorphIcon :icon="themeStore.isDark ? Sun : Moon" :size="20" reduced-motion="user" />
    </button>
  </div>
</template>
