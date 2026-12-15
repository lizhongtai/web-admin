<script setup lang="ts">
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    modelValue?: string | null
    placeholder?: string
    rows?: number
    disabled?: boolean
    error?: string
    class?: string
  }>(),
  {
    modelValue: '',
    placeholder: '',
    rows: 3,
    disabled: false,
    error: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <div class="w-full">
    <textarea
      :value="modelValue ?? ''"
      :rows="rows"
      :placeholder="placeholder"
      :disabled="disabled"
      :class="
        cn(
          'w-full resize-y rounded-xl border bg-paper/45 px-3 py-2 text-sm leading-relaxed text-ink caret-accent outline-none transition-all duration-200 placeholder:text-ink-3 dark:bg-paper/60',
          error
            ? 'border-sk-red ring-2 ring-sk-red/15'
            : 'border-line hover:border-line-strong hover:bg-paper/75 focus:border-accent focus:bg-card focus:ring-2 focus:ring-accent/20 dark:hover:bg-paper/85 dark:focus:bg-card-warm',
          disabled && 'cursor-not-allowed opacity-60',
          props.class
        )
      "
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
    <p v-if="error" class="mt-1 text-xs font-medium text-sk-red">{{ error }}</p>
  </div>
</template>
