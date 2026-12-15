<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { Search, Moon, Sun, Palette, CornerDownLeft } from 'lucide-vue-next'
import { PAPER_TONES, useThemeStore } from '@/stores/theme'
import type { SideNavGroup } from '@/types/nav'

const props = defineProps<{
  open: boolean
  groups: SideNavGroup[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  navigate: [path: string]
}>()

const themeStore = useThemeStore()
const query = ref('')
const activeIdx = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

interface CommandItem {
  id: string
  group: string
  title: string
  hint: string
  icon: Component
  run: () => void
}

const allItems = computed<CommandItem[]>(() => {
  const list: CommandItem[] = []
  for (const g of props.groups) {
    for (const item of g.items) {
      list.push({
        id: `nav-${item.path}`,
        group: `前往 · ${g.title}`,
        title: item.title,
        hint: item.path,
        icon: item.icon,
        run: () => emit('navigate', item.path)
      })
    }
  }
  list.push({
    id: 'act-toggle-dark',
    group: '主题与手账氛围',
    title: themeStore.isDark ? '切换到浅色奶油手账' : '切换到深夜台灯书桌',
    hint: '昼夜光波扩散',
    icon: themeStore.isDark ? Sun : Moon,
    run: () => themeStore.toggle({ x: window.innerWidth / 2, y: window.innerHeight / 3 })
  })
  for (const p of PAPER_TONES) {
    list.push({
      id: `paper-${p.value}`,
      group: '主题与手账氛围',
      title: `纸张色温：${p.label}`,
      hint: p.hint,
      icon: Palette,
      run: () => themeStore.setPaperTone(p.value)
    })
  }
  return list
})

const filtered = computed(() => {
  const kw = query.value.trim().toLowerCase()
  if (!kw) return allItems.value
  return allItems.value.filter(
    (i) =>
      i.title.toLowerCase().includes(kw) ||
      i.hint.toLowerCase().includes(kw) ||
      i.group.toLowerCase().includes(kw)
  )
})

watch(
  () => props.open,
  (val) => {
    if (val) {
      query.value = ''
      activeIdx.value = 0
      nextTick(() => inputRef.value?.focus())
    }
  }
)

watch(filtered, () => {
  activeIdx.value = 0
})

function close() {
  emit('update:open', false)
}

function execute(item?: CommandItem) {
  if (!item) return
  item.run()
  close()
}

function onGlobalKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    emit('update:open', !props.open)
    return
  }
  if (!props.open) return
  if (e.key === 'Escape') {
    close()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIdx.value = (activeIdx.value + 1) % Math.max(1, filtered.value.length)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIdx.value = (activeIdx.value - 1 + Math.max(1, filtered.value.length)) % Math.max(1, filtered.value.length)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    execute(filtered.value[activeIdx.value])
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-backdrop">
      <div
        v-if="open"
        class="fixed inset-0 z-[115] flex items-start justify-center bg-black/40 px-4 pt-[12vh] backdrop-blur-[3px]"
        @click.self="close"
      >
        <div class="animate-pop washi-tape w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-card shadow-lg">
          <div class="flex items-center gap-3 border-b border-line-hair px-4 py-3.5">
            <Search class="h-4.5 w-4.5 shrink-0 text-accent" />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              placeholder="搜索页面、切换纸张色温或昼夜模式…"
              class="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-3"
            />
            <kbd class="rounded-md border border-line-weak bg-paper-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-3">
              ESC
            </kbd>
          </div>

          <div class="max-h-80 overflow-y-auto p-2">
            <div v-if="filtered.length" class="space-y-0.5">
              <button
                v-for="(item, idx) in filtered"
                :key="item.id"
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150"
                :class="
                  idx === activeIdx
                    ? 'bg-accent-soft text-accent shadow-xs'
                    : 'text-ink hover:bg-paper-elevated'
                "
                @mouseenter="activeIdx = idx"
                @click="execute(item)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <component :is="item.icon" class="h-4 w-4 shrink-0" />
                  <div class="min-w-0">
                    <div class="truncate text-xs font-bold">{{ item.title }}</div>
                    <div class="truncate text-[10px] opacity-70">{{ item.group }} · {{ item.hint }}</div>
                  </div>
                </div>
                <CornerDownLeft v-if="idx === activeIdx" class="h-3.5 w-3.5 shrink-0 opacity-80" />
              </button>
            </div>
            <div v-else class="py-10 text-center text-xs text-ink-3">
              没有找到匹配的页面或命令
            </div>
          </div>

          <div class="flex items-center justify-between border-t border-line-hair bg-paper/55 px-4 py-2 text-[10px] text-ink-3">
            <span>↑↓ 选择 · Enter 直达</span>
            <span>快捷唤起：Ctrl + K</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
