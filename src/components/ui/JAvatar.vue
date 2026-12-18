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
  male: 'text-white shadow-2xs',
  female: 'text-white shadow-2xs',
  warm: 'text-white shadow-2xs',
  sky: 'text-white shadow-2xs',
  accent: 'border border-accent/20 bg-accent-soft text-accent',
  neutral: 'border border-line-weak bg-paper-elevated text-ink-2'
}

const toneStyles: Partial<Record<JAvatarTone, Record<string, string>>> = {
  male: { backgroundImage: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)', backgroundColor: '#0284c7' },
  female: { backgroundImage: 'linear-gradient(135deg, #f43f5e 0%, #fb7185 100%)', backgroundColor: '#f43f5e' },
  warm: { backgroundImage: 'linear-gradient(135deg, #d97706 0%, #f97316 100%)', backgroundColor: '#d97706' },
  sky: { backgroundImage: 'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)', backgroundColor: '#0284c7' }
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

const inlineStyle = computed(() => toneStyles[props.tone])
</script>

<template>
  <span :class="classes" :style="inlineStyle" aria-hidden="true">
    {{ initial }}
  </span>
</template>
