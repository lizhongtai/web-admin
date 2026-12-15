<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import JDatePicker from './JDatePicker.vue'

const props = withDefaults(
  defineProps<{
    modelValue?: string | number | null
    type?: string
    placeholder?: string
    disabled?: boolean
    clearable?: boolean
    error?: string
    id?: string
    autocomplete?: string
    class?: string
  }>(),
  {
    modelValue: '',
    type: 'text',
    placeholder: '',
    disabled: false,
    clearable: false,
    error: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [e: FocusEvent]
  blur: [e: FocusEvent]
  enter: []
  clear: []
}>()

function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLInputElement).value)
}

function clear() {
  emit('update:modelValue', '')
  emit('clear')
}
</script>

<template>
  <JDatePicker
    v-if="type === 'date'"
    :id="id"
    :model-value="modelValue === null || modelValue === undefined ? '' : String(modelValue)"
    :placeholder="placeholder || '选择日期'"
    :disabled="disabled"
    :clearable="clearable"
    :error="error"
    :class="props.class"
    @update:model-value="emit('update:modelValue', $event)"
    @clear="emit('clear')"
  />
  <div v-else class="w-full">
    <div
      :class="
        cn(
          'group relative flex h-9.5 w-full items-center rounded-xl border bg-paper/45 px-3 text-[13.5px] text-ink shadow-xs transition-all duration-200 dark:bg-paper/60',
          error
            ? 'animate-shake border-sk-red ring-[3px] ring-sk-red/12'
            : 'border-line hover:border-line-strong hover:bg-paper/75 focus-within:border-accent/70 focus-within:bg-card focus-within:ring-[3px] focus-within:ring-accent/14 dark:hover:bg-paper/85 dark:focus-within:bg-card-warm',
          disabled && 'cursor-not-allowed opacity-60',
          props.class
        )
      "
    >
      <span v-if="$slots.prefix" class="mr-2 flex shrink-0 items-center text-ink-3 transition-colors group-focus-within:text-ink-2">
        <slot name="prefix" />
      </span>
      <input
        :id="id"
        :type="type"
        :value="modelValue ?? ''"
        :placeholder="placeholder"
        :disabled="disabled"
        :autocomplete="autocomplete"
        class="h-full w-full min-w-0 bg-transparent text-[13.5px] text-ink caret-accent outline-none placeholder:text-ink-3/85"
        @input="onInput"
        @focus="emit('focus', $event)"
        @blur="emit('blur', $event)"
        @keydown.enter="emit('enter')"
      />
      <button
        v-if="clearable && modelValue !== '' && modelValue !== null && !disabled"
        type="button"
        class="ml-1.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-paper-elevated hover:text-ink"
        @click="clear"
      >
        <X class="h-3.5 w-3.5" />
      </button>
      <span v-if="$slots.suffix" class="ml-2 flex shrink-0 items-center text-ink-3">
        <slot name="suffix" />
      </span>
    </div>
    <p v-if="error" class="mt-1 text-xs font-medium text-sk-red">{{ error }}</p>
  </div>
</template>
