<script setup lang="ts">
import { computed, ref } from 'vue'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'btn-spring relative overflow-hidden inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl font-medium select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'btn-sheen bg-accent text-accent-fg shadow-xs hover:bg-accent-hover hover:-translate-y-[1.5px] hover:shadow-md',
        secondary:
          'border border-line bg-card text-ink shadow-xs hover:bg-paper-elevated hover:border-line-strong hover:-translate-y-[1px] hover:shadow-sm',
        outline:
          'border border-dashed border-line-strong bg-transparent text-ink hover:bg-paper-elevated',
        soft:
          'bg-accent-soft text-accent hover:bg-accent/18 hover:-translate-y-[1px]',
        ghost:
          'bg-transparent text-ink-2 hover:bg-paper-elevated hover:text-ink',
        danger:
          'btn-sheen bg-sk-red text-white shadow-xs hover:opacity-92 hover:-translate-y-[1.5px] hover:shadow-md'
      },
      size: {
        xs: 'h-7 px-2.5 text-xs rounded-lg',
        sm: 'h-8 px-3 text-xs rounded-lg',
        md: 'h-9 px-4 text-sm',
        lg: 'h-10.5 px-5 text-sm',
        icon: 'h-9 w-9 p-0'
      }
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md'
    }
  }
)

type ButtonVariants = VariantProps<typeof buttonVariants>

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariants['variant']
    size?: ButtonVariants['size']
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
    class?: string
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    loading: false,
    disabled: false
  }
)

interface Ripple {
  id: number
  x: number
  y: number
  size: number
}

const ripples = ref<Ripple[]>([])
const hoverPos = ref<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false })
let rippleSeq = 1

function onPointerMove(e: PointerEvent) {
  if (props.disabled || props.loading) return
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  hoverPos.value = { x: e.clientX - rect.left, y: e.clientY - rect.top, active: true }
}

function onPointerLeave() {
  hoverPos.value.active = false
}

function spawnRipple(e: MouseEvent) {
  if (props.disabled || props.loading) return
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const size = Math.max(rect.width, rect.height) * 1.9
  const id = rippleSeq++
  ripples.value.push({
    id,
    x: e.clientX - rect.left - size / 2,
    y: e.clientY - rect.top - size / 2,
    size
  })
  window.setTimeout(() => {
    const idx = ripples.value.findIndex((r) => r.id === id)
    if (idx !== -1) ripples.value.splice(idx, 1)
  }, 560)
}

const classes = computed(() => cn(buttonVariants({ variant: props.variant, size: props.size }), props.class))
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :class="classes"
    @mousedown="spawnRipple"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <!-- #1-113 光标扩散高光层 -->
    <span
      v-if="variant === 'primary' || variant === 'danger' || variant === 'soft'"
      class="pointer-events-none absolute inset-0 transition-opacity duration-200"
      :style="{
        opacity: hoverPos.active ? 1 : 0,
        background: `radial-gradient(96px circle at ${hoverPos.x}px ${hoverPos.y}px, rgba(255,255,255,0.28), transparent 70%)`
      }"
    />
    <span
      v-for="r in ripples"
      :key="r.id"
      class="ink-ripple pointer-events-none absolute rounded-full"
      :style="{
        left: `${r.x}px`,
        top: `${r.y}px`,
        width: `${r.size}px`,
        height: `${r.size}px`
      }"
    />
    <Loader2 v-if="loading" class="h-3.5 w-3.5 animate-spin" />
    <slot />
  </button>
</template>
