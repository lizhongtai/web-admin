<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Search, X } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import JAvatar, { type JAvatarTone } from './JAvatar.vue'

export type SelectDotTone = 'green' | 'red' | 'yellow' | 'blue' | 'accent' | 'neutral'

export interface SelectOption {
  label: string
  value: string | number
  hint?: string
  disabled?: boolean
  avatarName?: string
  avatarTone?: JAvatarTone
  avatarFallback?: string
  dotTone?: SelectDotTone
  badge?: string
}

const dotToneClasses: Record<SelectDotTone, string> = {
  green: 'bg-sk-green',
  red: 'bg-sk-red',
  yellow: 'bg-amber-500',
  blue: 'bg-sky-500',
  accent: 'bg-accent',
  neutral: 'bg-ink-3/70'
}

type SelectModelValue = string | number | Array<string | number> | null | undefined

const props = withDefaults(
  defineProps<{
    modelValue?: SelectModelValue
    options?: SelectOption[]
    placeholder?: string
    clearable?: boolean
    searchable?: boolean
    multiple?: boolean
    disabled?: boolean
    class?: string
  }>(),
  {
    modelValue: undefined,
    options: () => [],
    placeholder: '请选择',
    clearable: false,
    searchable: false,
    multiple: false,
    disabled: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: any]
  change: [value: any]
}>()

const open = ref(false)
const keyword = ref('')
const rootRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

const safeOptions = computed(() => (Array.isArray(props.options) ? props.options : []))

const selectedValues = computed<Array<string | number>>(() => {
  if (!props.multiple) return []
  return Array.isArray(props.modelValue) ? props.modelValue : []
})

const selectedOptions = computed<SelectOption[]>(() => {
  if (!props.multiple) return []
  const set = new Set(selectedValues.value.map((v) => String(v)))
  return safeOptions.value.filter((opt) => set.has(String(opt.value)))
})

const selectedOption = computed(() => {
  if (props.multiple) return selectedOptions.value[0]
  if (props.modelValue === undefined || props.modelValue === null || props.modelValue === '') {
    return undefined
  }
  return safeOptions.value.find((opt) => String(opt.value) === String(props.modelValue))
})

const hasSelection = computed(() =>
  props.multiple ? selectedValues.value.length > 0 : Boolean(selectedOption.value)
)

function isOptionSelected(opt: SelectOption): boolean {
  if (props.multiple) {
    return selectedValues.value.some((v) => String(v) === String(opt.value))
  }
  return props.modelValue !== undefined && props.modelValue !== null && String(opt.value) === String(props.modelValue)
}

const filteredOptions = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return safeOptions.value
  return safeOptions.value.filter(
    (o) =>
      o.label.toLowerCase().includes(kw) ||
      (o.hint && o.hint.toLowerCase().includes(kw)) ||
      (o.badge && o.badge.toLowerCase().includes(kw))
  )
})

function updatePosition() {
  const el = rootRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const viewportH = window.innerHeight
  const viewportW = window.innerWidth
  const visibleCount = Math.max(filteredOptions.value.length, 1)
  const estMenuH = Math.min(340, visibleCount * 46 + (props.searchable ? 52 : 16) + (props.multiple ? 36 : 0))
  const spaceBelow = viewportH - rect.bottom - 8
  const openUpward = spaceBelow < estMenuH && rect.top > spaceBelow
  const width = Math.max(rect.width, props.multiple ? 228 : 196)
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8))

  if (openUpward) {
    menuStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      bottom: `${viewportH - rect.top + 6}px`,
      width: `${width}px`,
      zIndex: '9999'
    }
  } else {
    menuStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      top: `${rect.bottom + 6}px`,
      width: `${width}px`,
      zIndex: '9999'
    }
  }
}

async function toggle() {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    await nextTick()
    updatePosition()
  } else {
    keyword.value = ''
  }
}

function select(opt: SelectOption) {
  if (opt.disabled) return
  if (props.multiple) {
    const cur = [...selectedValues.value]
    const idx = cur.findIndex((v) => String(v) === String(opt.value))
    if (idx === -1) cur.push(opt.value)
    else cur.splice(idx, 1)
    emit('update:modelValue', cur)
    emit('change', cur)
    return
  }
  emit('update:modelValue', opt.value)
  emit('change', opt.value)
  open.value = false
  keyword.value = ''
}

function clear() {
  if (props.multiple) {
    emit('update:modelValue', [])
    emit('change', [])
    return
  }
  emit('update:modelValue', undefined)
  emit('change', undefined)
}

function onDocMouseDown(e: MouseEvent) {
  const target = e.target as Node
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) {
    return
  }
  open.value = false
  keyword.value = ''
}

function onKeydown(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopPropagation()
    open.value = false
    keyword.value = ''
  }
}

function onWindowReposition() {
  if (open.value) updatePosition()
}

watch(keyword, () => {
  if (open.value) {
    nextTick(updatePosition)
  }
})

watch(open, (val) => {
  if (val) {
    window.addEventListener('resize', onWindowReposition)
    window.addEventListener('scroll', onWindowReposition, true)
    window.addEventListener('keydown', onKeydown, true)
  } else {
    window.removeEventListener('resize', onWindowReposition)
    window.removeEventListener('scroll', onWindowReposition, true)
    window.removeEventListener('keydown', onKeydown, true)
  }
})

onMounted(() => document.addEventListener('mousedown', onDocMouseDown))
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown)
  window.removeEventListener('resize', onWindowReposition)
  window.removeEventListener('scroll', onWindowReposition, true)
  window.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <div ref="rootRef" :class="cn('relative w-full', props.class)">
    <button
      type="button"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      class="flex h-9.5 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-3 text-left text-[13.5px] shadow-xs transition-all duration-200 hover:border-line-strong hover:bg-paper/75 focus-visible:border-accent/70 focus-visible:bg-card focus-visible:ring-[3px] focus-visible:ring-accent/14 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-paper/60 dark:hover:bg-paper/85 dark:focus-visible:bg-card-warm"
      :class="open && 'border-accent/65 ring-[3px] ring-accent/12'"
      @click="toggle"
    >
      <span v-if="multiple && selectedOptions.length > 1" class="flex min-w-0 flex-1 items-center gap-2">
        <span class="flex shrink-0 items-center -space-x-1.5">
          <JAvatar
            v-for="opt in selectedOptions.slice(0, 3)"
            :key="String(opt.value)"
            :name="opt.avatarName || opt.label"
            size="sm"
            :tone="opt.avatarTone || 'warm'"
            :fallback="opt.avatarFallback || '?'"
            class="!h-5.5 !w-5.5 !text-[10px] ring-2 ring-card"
          />
        </span>
        <span class="truncate text-[13px] font-semibold text-ink">
          已选 {{ selectedOptions.length }} 项
        </span>
      </span>

      <span v-else-if="selectedOption" class="flex min-w-0 flex-1 items-center gap-2">
        <JAvatar
          v-if="selectedOption.avatarName"
          :name="selectedOption.avatarName"
          size="sm"
          :tone="selectedOption.avatarTone || 'warm'"
          :fallback="selectedOption.avatarFallback || '?'"
          class="!h-5.5 !w-5.5 !text-[10px]"
        />
        <span
          v-else-if="selectedOption.dotTone"
          class="h-2 w-2 shrink-0 rounded-full"
          :class="dotToneClasses[selectedOption.dotTone]"
        />
        <span class="truncate font-medium text-ink">{{ selectedOption.label }}</span>
        <span
          v-if="!multiple && selectedOption.hint"
          class="num-tabular hidden truncate text-[11px] text-ink-3 sm:inline"
        >
          {{ selectedOption.hint }}
        </span>
      </span>

      <span v-else class="truncate text-ink-3/85">
        {{ placeholder }}
      </span>

      <span class="flex shrink-0 items-center gap-1 text-ink-3">
        <span
          v-if="clearable && hasSelection && !disabled"
          class="flex h-4.5 w-4.5 items-center justify-center rounded-full hover:bg-paper-elevated hover:text-ink"
          @click.stop="clear"
        >
          <X class="h-3 w-3" />
        </span>
        <ChevronDown
          class="h-4 w-4 transition-transform duration-200"
          :class="open && 'rotate-180 text-accent'"
        />
      </span>
    </button>

    <Teleport to="body">
      <Transition name="dialog-pop">
        <div
          v-if="open"
          ref="menuRef"
          role="listbox"
          :aria-multiselectable="multiple || undefined"
          :style="menuStyle"
          class="overflow-hidden rounded-2xl border border-line-weak bg-card p-1.5 shadow-xl"
        >
          <div v-if="searchable" class="relative mb-1 border-b border-line-hair px-1 pb-1.5 pt-0.5">
            <Search class="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-3" />
            <input
              v-model="keyword"
              type="text"
              placeholder="搜索姓名、编号或选项..."
              class="h-7.5 w-full rounded-lg bg-paper pl-7.5 pr-2 text-xs text-ink outline-none placeholder:text-ink-3"
            />
          </div>
          <div class="max-h-64 overflow-y-auto py-0.5">
            <button
              v-for="opt in filteredOptions"
              :key="String(opt.value)"
              type="button"
              role="option"
              :aria-selected="isOptionSelected(opt)"
              :disabled="opt.disabled"
              class="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-45"
              :class="isOptionSelected(opt) ? 'bg-accent-soft font-semibold text-accent' : 'text-ink'"
              @click="select(opt)"
            >
              <div class="flex min-w-0 flex-1 items-center gap-2.5">
                <JAvatar
                  v-if="opt.avatarName"
                  :name="opt.avatarName"
                  size="sm"
                  :tone="opt.avatarTone || 'warm'"
                  :fallback="opt.avatarFallback || '?'"
                />
                <span
                  v-else-if="opt.dotTone"
                  class="h-2 w-2 shrink-0 rounded-full"
                  :class="dotToneClasses[opt.dotTone]"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate">{{ opt.label }}</span>
                    <span
                      v-if="opt.badge"
                      class="shrink-0 rounded-md bg-paper px-1.5 py-0.5 text-[10px] font-medium text-ink-3"
                    >
                      {{ opt.badge }}
                    </span>
                  </div>
                  <div v-if="opt.hint" class="num-tabular truncate text-[11px] text-ink-3">
                    {{ opt.hint }}
                  </div>
                </div>
              </div>
              <span
                v-if="multiple"
                class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors"
                :class="isOptionSelected(opt) ? 'border-accent bg-accent text-white' : 'border-line-strong bg-transparent'"
              >
                <Check v-if="isOptionSelected(opt)" class="h-3 w-3" />
              </span>
              <Check v-else-if="isOptionSelected(opt)" class="h-3.5 w-3.5 shrink-0" />
            </button>
            <div v-if="!filteredOptions.length" class="py-6 text-center text-xs text-ink-3">
              没有匹配项
            </div>
          </div>
          <div
            v-if="multiple && selectedValues.length"
            class="mt-1 flex items-center justify-between border-t border-line-hair px-2 pt-1.5 pb-0.5 text-[11px] text-ink-3"
          >
            <span class="num-tabular">已选 {{ selectedValues.length }} 项</span>
            <button
              type="button"
              class="cursor-pointer font-semibold text-accent hover:underline"
              @click.stop="clear"
            >
              清空选择
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
