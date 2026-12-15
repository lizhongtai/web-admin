<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    tape?: boolean
    interactive?: boolean
    spotlight?: boolean
    tilt?: boolean
    dashed?: boolean
    padded?: boolean
    class?: string
  }>(),
  {
    tape: false,
    interactive: false,
    spotlight: true,
    tilt: false,
    dashed: false,
    padded: true
  }
)

const cardRef = ref<HTMLElement | null>(null)
const spotX = ref(50)
const spotY = ref(50)
const hovering = ref(false)

function onMove(e: MouseEvent) {
  if (!cardRef.value || !props.spotlight) return
  const rect = cardRef.value.getBoundingClientRect()
  spotX.value = ((e.clientX - rect.left) / rect.width) * 100
  spotY.value = ((e.clientY - rect.top) / rect.height) * 100
}

function onEnter() {
  hovering.value = true
}

function onLeave() {
  hovering.value = false
}

const mergedStyle = computed(() => {
  const s: Record<string, string> = {}
  if (hovering.value && props.spotlight) {
    s.backgroundImage = `radial-gradient(380px circle at ${spotX.value}% ${spotY.value}%, var(--spotlight-tint), transparent 68%)`
  }
  return s
})
</script>

<template>
  <div
    ref="cardRef"
    :style="mergedStyle"
    :class="
      cn(
        'journal-card relative',
        tape && 'washi-tape',
        (interactive || tilt) && 'journal-card-interactive cursor-pointer',
        dashed && 'border-dashed border-line',
        padded && 'p-5',
        props.class
      )
    "
    @mousemove="onMove"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
  >
    <slot />
  </div>
</template>
