<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'

export type JAvatarSize = 'sm' | 'md' | 'lg'
export type JAvatarTone = 'male' | 'female' | 'warm' | 'sky' | 'accent' | 'neutral'

const props = withDefaults(
  defineProps<{
    name?: string | null
    size?: JAvatarSize
    tone?: JAvatarTone
    fallback?: string
    class?: string
  }>(),
  {
    name: '',
    size: 'sm',
    tone: 'warm',
    fallback: '?'
  }
)

const sizeClasses: Record<JAvatarSize, string> = {
  sm: 'h-7 w-7 rounded-full text-[11px]',
  md: 'h-8 w-8 rounded-full text-xs',
  lg: 'h-12 w-12 rounded-2xl text-lg'
}

const toneClasses: Record<JAvatarTone, string> = {
  male: 'bg-gradient-to-br from-sky-600 to-sky-500 text-white shadow-2xs',
  female: 'bg-gradient-to-br from-rose-500 to-rose-400 text-white shadow-2xs',
  warm: 'bg-gradient-to-br from-amber-600/90 to-orange-500/85 text-white shadow-2xs',
  sky: 'bg-gradient-to-br from-sky-600 to-cyan-500 text-white shadow-2xs',
  accent: 'border border-accent/20 bg-accent-soft text-accent',
  neutral: 'border border-line-weak bg-paper-elevated text-ink-2'
}

const initial = computed(() => {
  const cleaned = String(props.name ?? '').trim()
  return cleaned ? cleaned.charAt(0) : props.fallback
})

const classes = computed(() =>
  cn(
    'inline-flex shrink-0 items-center justify-center font-bold select-none',
    sizeClasses[props.size],
    toneClasses[props.tone],
    props.class
  )
)
</script>

<template>
  <span :class="classes" aria-hidden="true">
    {{ initial }}
  </span>
</template>
