<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
  tag?: string
}>()
</script>

<template>
  <header class="stagger-1 mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line-hair pb-4">
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2.5">
        <h1 class="text-[24px] leading-tight font-semibold tracking-[-0.028em] text-ink sm:text-[26px]">
          {{ title }}
        </h1>
        <span
          v-if="tag"
          class="num-tabular inline-flex items-center rounded-full border border-line-weak bg-card-warm px-2.5 py-0.5 text-[11.5px] font-medium text-ink-2"
        >
          {{ tag }}
        </span>
      </div>
      <p v-if="subtitle" class="mt-1.5 text-[13px] leading-relaxed text-ink-2">
        {{ subtitle }}
      </p>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2.5">
      <slot name="actions" />
    </div>
  </header>
</template>
