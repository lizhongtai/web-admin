<script setup lang="ts">
defineProps<{
  label: string
  required?: boolean
  hint?: string
  error?: string
}>()
</script>

<template>
  <div class="group/field space-y-1.5">
    <label class="flex items-center justify-between gap-2 text-[12px] font-semibold tracking-wide text-ink-2 transition-colors duration-200 group-focus-within/field:text-accent">
      <span class="inline-flex items-center gap-1.5">
        <span class="h-1.5 w-1.5 rounded-full bg-accent/0 transition-all duration-200 group-focus-within/field:scale-100 group-focus-within/field:bg-accent" />
        <span>{{ label }}</span>
        <span v-if="required" class="text-sk-red">*</span>
      </span>
      <span v-if="hint" class="text-[11px] font-normal text-ink-3">
        {{ hint }}
      </span>
    </label>
    <div :class="error && 'animate-shake-x'">
      <slot />
    </div>
    <p v-if="error" class="animate-shake-x text-xs font-semibold text-sk-red">{{ error }}</p>
  </div>
</template>
