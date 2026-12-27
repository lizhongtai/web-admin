<script setup lang="ts">
/**
 * #1-244 头像叠入选择（Avatar stack picker）—— 按原版规格 1:1 实现
 * MIT License (c) Lorenzo Cabra · https://motion.sadjjk.cn/?lang=zh-Hans#1-244
 *
 * - 头像直径 28px，相邻重叠 10px（-ml-2.5），带 2px 深色描边；
 * - 选中落入：从 scale(0.2) translateY(-10px) rotate(-22deg) 按弹簧落入并晃过水平回正；
 * - 取消退场：缩到 scale(0.2) rotate(14deg) 0.16s 淡出，其余头像丝滑左移补位。
 */
import { computed, ref } from 'vue'
import { Search, Check, X } from 'lucide-vue-next'
import { genderAvatarTone } from '@/utils/selectOptions'

export interface PickerPerson {
  id: number
  label: string
  hint?: string
  gender?: number | null
}

const props = withDefaults(
  defineProps<{
    modelValue: number[]
    options: PickerPerson[]
    lockedIds?: number[]
    lockedLabel?: string
    emptyText?: string
    searchPlaceholder?: string
  }>(),
  {
    lockedIds: () => [],
    lockedLabel: '已分配',
    emptyText: '未选择人员',
    searchPlaceholder: '搜索姓名或编号…'
  }
)

const emit = defineEmits<{
  'update:modelValue': [ids: number[]]
}>()

const keyword = ref('')
const palette = ['#e07a5f', '#7a5cff', '#2ec4b6', '#55739c', '#e8b64c']

function avatarBg(person: PickerPerson): string {
  if (person.gender === 1 || person.gender === 2) {
    return genderAvatarTone(person.gender) === 'female' ? '#f43f5e' : '#0284c7'
  }
  const safeId = Math.abs(Math.trunc(Number(person.id) || 0))
  return palette[safeId % palette.length]
}

const lockedIdSet = computed(() => new Set((props.lockedIds ?? []).map(Number)))

const lockedPeople = computed(() =>
  (props.lockedIds ?? [])
    .map((id) => props.options.find((o) => o.id === Number(id)))
    .filter((x): x is PickerPerson => Boolean(x))
)

const addedPeople = computed(() =>
  props.modelValue
    .filter((id) => !lockedIdSet.value.has(Number(id)))
    .map((id) => props.options.find((o) => o.id === Number(id)))
    .filter((x): x is PickerPerson => Boolean(x))
)

const combinedPeople = computed(() => [
  ...lockedPeople.value.map((p) => ({ ...p, locked: true })),
  ...addedPeople.value.map((p) => ({ ...p, locked: false }))
])

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const base = kw
    ? props.options.filter(
        (o) => o.label.toLowerCase().includes(kw) || (o.hint && o.hint.toLowerCase().includes(kw))
      )
    : props.options
  if (!lockedIdSet.value.size) return base
  return [...base].sort((a, b) => {
    const la = lockedIdSet.value.has(a.id) ? 0 : 1
    const lb = lockedIdSet.value.has(b.id) ? 0 : 1
    return la - lb
  })
})

function isLocked(id: number): boolean {
  return lockedIdSet.value.has(Number(id))
}

function isChecked(id: number): boolean {
  return isLocked(id) || props.modelValue.includes(id)
}

function toggle(id: number) {
  if (isLocked(id)) return
  const next = [...props.modelValue]
  const idx = next.indexOf(id)
  if (idx === -1) next.push(id)
  else next.splice(idx, 1)
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="space-y-2.5">
    <!-- 原版 44px 高、圆角 20px 深靛蓝叠放胶囊 -->
    <div class="flex min-h-[44px] items-center justify-between gap-2 rounded-[20px] bg-[#28235E] px-3.5 py-1.5 text-white shadow-sm transition-all duration-220">
      <div v-if="combinedPeople.length" class="flex min-w-0 items-center">
        <TransitionGroup name="avatar-drop" tag="div" class="flex items-center">
          <button
            v-for="(p, idx) in combinedPeople.slice(0, 8)"
            :key="`${p.locked ? 'l' : 'a'}-${p.id}`"
            type="button"
            :title="p.locked ? `${p.label}（${lockedLabel}）` : `点击移除 ${p.label}`"
            class="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border-2 border-[#28235E] text-[11px] font-bold text-white shadow-xs transition-transform hover:z-20 hover:scale-115"
            :class="p.locked ? 'cursor-default opacity-90' : 'cursor-pointer'"
            :style="{
              backgroundColor: avatarBg(p),
              marginLeft: idx === 0 ? '0px' : '-10px',
              zIndex: 20 - idx
            }"
            @click="!p.locked && toggle(p.id)"
          >
            {{ p.label.charAt(0) }}
          </button>
        </TransitionGroup>
        <span
          v-if="combinedPeople.length > 8"
          class="num-tabular relative z-10 -ml-2.5 flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border-2 border-[#28235E] bg-white/20 text-[10px] font-bold text-white"
        >
          +{{ combinedPeople.length - 8 }}
        </span>
        <span class="num-tabular ml-2.5 truncate text-xs font-semibold text-white/85">
          <template v-if="lockedPeople.length && addedPeople.length">
            已选 {{ lockedPeople.length }} · 新增 +{{ addedPeople.length }} 人
          </template>
          <template v-else-if="lockedPeople.length">
            已选 {{ lockedPeople.length }} 人
          </template>
          <template v-else>
            {{ addedPeople.length }} 人
          </template>
        </span>
      </div>
      <span v-else class="text-xs font-medium text-white/60">{{ emptyText }}</span>

      <button
        v-if="addedPeople.length"
        type="button"
        class="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-white/12 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/22"
        @click="emit('update:modelValue', [])"
      >
        <X class="h-3 w-3" /> {{ lockedPeople.length ? '清空新增' : '清空' }}
      </button>
    </div>

    <!-- 展开名单 -->
    <div class="rounded-2xl border border-line-weak bg-card p-2.5">
      <div class="relative mb-2">
        <Search class="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-3" />
        <input
          v-model="keyword"
          type="text"
          :placeholder="searchPlaceholder"
          class="h-7.5 w-full rounded-lg bg-paper/75 pl-8 pr-2 text-xs text-ink outline-none placeholder:text-ink-3"
        />
      </div>
      <div class="max-h-48 space-y-1 overflow-y-auto">
        <button
          v-for="st in filtered"
          :key="st.id"
          type="button"
          class="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors"
          :class="isLocked(st.id) ? 'cursor-default bg-paper/65 opacity-85' : 'cursor-pointer hover:bg-paper-elevated'"
          @click="toggle(st.id)"
        >
          <span class="flex min-w-0 items-center gap-2.5">
            <span
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
              :style="{ backgroundColor: avatarBg(st) }"
            >
              {{ st.label.charAt(0) }}
            </span>
            <span class="truncate font-semibold text-ink">{{ st.label }}</span>
            <span v-if="st.hint" class="truncate text-[10px] text-ink-3">{{ st.hint }}</span>
            <span
              v-if="isLocked(st.id)"
              class="shrink-0 rounded-full border border-sk-green/30 bg-sk-green-face px-1.5 py-0.5 text-[10px] font-bold text-sk-green"
            >
              {{ lockedLabel }}
            </span>
          </span>
          <span
            class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200"
            style="transition-timing-function: var(--ease-spring)"
            :style="
              isChecked(st.id)
                ? { backgroundColor: avatarBg(st), borderColor: avatarBg(st) }
                : {}
            "
            :class="isChecked(st.id) ? 'scale-105 text-white' : 'border-line-strong bg-transparent'"
          >
            <Check v-if="isChecked(st.id)" class="h-3 w-3" />
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.avatar-drop-enter-active {
  animation: av-in 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.avatar-drop-leave-active {
  transition: all 0.16s ease-in;
}
.avatar-drop-leave-to {
  opacity: 0;
  transform: scale(0.2) rotate(14deg);
}
.avatar-drop-move {
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes av-in {
  0% {
    opacity: 0;
    transform: translateY(-10px) scale(0.2) rotate(-22deg);
  }
  70% {
    opacity: 1;
    transform: translateY(1px) scale(1.06) rotate(4deg);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
</style>
