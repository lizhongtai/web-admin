<script setup lang="ts">
import { computed } from 'vue'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium leading-4.5 whitespace-nowrap transition-colors',
  {
    variants: {
      tone: {
        neutral: 'border-line-weak bg-paper-elevated/85 text-ink-2',
        accent: 'border-accent/20 bg-accent-soft text-accent',
        red: 'border-sk-red/20 bg-sk-red-face text-sk-red',
        green: 'border-sk-green/20 bg-sk-green-face text-sk-green',
        blue: 'border-sk-blue/20 bg-sk-blue-face text-sk-blue',
        yellow: 'border-sk-yellow/25 bg-sk-yellow-face text-sk-yellow',
        dashed: 'border-dashed border-line bg-transparent text-ink-2'
      }
    },
    defaultVariants: {
      tone: 'neutral'
    }
  }
)

type BadgeVariants = VariantProps<typeof badgeVariants>

const props = withDefaults(
  defineProps<{
    tone?: BadgeVariants['tone']
    dot?: boolean
    pulse?: boolean
    class?: string
  }>(),
  {
    tone: 'neutral',
    dot: false,
    pulse: false
  }
)

const classes = computed(() => cn(badgeVariants({ tone: props.tone }), props.class))
</script>

<template>
  <span :class="classes">
    <span v-if="dot" class="relative flex h-1.5 w-1.5">
      <span
        v-if="pulse"
        class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-current opacity-75"
      />
      <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
    </span>
    <slot />
  </span>
</template>
