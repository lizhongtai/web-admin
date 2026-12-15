<script setup lang="ts">
/**
 * #1-076 回到顶部进度环（Back-to-top progress ring）：
 * 滚动超过 240px 后弹性浮出，外环 SVG 实时展示页面滚动进度
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowUp } from 'lucide-vue-next'

const progress = ref(0)
const visible = ref(false)
const R = 18
const CIRC = 2 * Math.PI * R

const dashOffset = computed(() => CIRC * (1 - progress.value))

function onScroll() {
  const scrollTop = window.scrollY || document.documentElement.scrollTop
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  progress.value = Math.min(1, Math.max(0, scrollTop / maxScroll))
  visible.value = scrollTop > 220
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <Transition name="dialog-pop">
    <button
      v-if="visible"
      type="button"
      title="回到顶部"
      aria-label="回到顶部"
      class="btn-spring group fixed right-6 bottom-6 z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-card text-ink shadow-md transition-all hover:-translate-y-1 hover:text-accent hover:shadow-lg"
      @click="scrollToTop"
    >
      <svg class="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" :r="R" fill="none" stroke="var(--line-weak)" stroke-width="2.5" />
        <circle
          cx="22"
          cy="22"
          :r="R"
          fill="none"
          stroke="var(--accent)"
          stroke-width="2.5"
          stroke-linecap="round"
          :stroke-dasharray="CIRC"
          :stroke-dashoffset="dashOffset"
          class="transition-[stroke-dashoffset] duration-100"
        />
      </svg>
      <ArrowUp class="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5" />
    </button>
  </Transition>
</template>
