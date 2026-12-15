<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-050 树状菜单（Tree menu）
 * - 左侧竖向主干 + 圆角枝杈连接一级分组与二级菜单节点
 * - 展开分组时子枝杈逐条生长、子项淡入
 * - 勾选任意权限节点时，主干到该项的圆角折线路径亮起朱橙色光流与涟漪环，条目变为强调选中态
 */
import { ref } from 'vue'
import { ChevronRight, Check } from 'lucide-vue-next'

export interface TreeMenuGroup {
  groupName: string
  items: Array<{ code: string; name: string }>
}

const props = defineProps<{
  groups: TreeMenuGroup[]
  modelValue: string[]
}>()

const emit = defineEmits<{
  'update:modelValue': [codes: string[]]
}>()

const openGroups = ref<Record<string, boolean>>({})
const litCode = ref<string | null>(null)
let litTimer = 0

function isGroupOpen(name: string) {
  return openGroups.value[name] !== false
}

function toggleGroup(name: string) {
  openGroups.value[name] = !isGroupOpen(name)
}

function isChecked(code: string) {
  return props.modelValue.includes(code)
}

function groupCheckedCount(g: TreeMenuGroup) {
  return g.items.filter((i) => props.modelValue.includes(i.code)).length
}

function toggleItem(code: string) {
  const next = [...props.modelValue]
  const idx = next.indexOf(code)
  if (idx === -1) {
    next.push(code)
    litCode.value = code
    window.clearTimeout(litTimer)
    litTimer = window.setTimeout(() => {
      if (litCode.value === code) litCode.value = null
    }, 900)
  } else {
    next.splice(idx, 1)
  }
  emit('update:modelValue', next)
}

function toggleWholeGroup(g: TreeMenuGroup) {
  const allChecked = g.items.every((i) => props.modelValue.includes(i.code))
  const set = new Set(props.modelValue)
  for (const item of g.items) {
    if (allChecked) set.delete(item.code)
    else set.add(item.code)
  }
  emit('update:modelValue', Array.from(set))
}
</script>

<template>
  <div class="relative pl-5">
    <!-- 左侧竖向主干（原版 TX 树干） -->
    <div class="pointer-events-none absolute bottom-4 left-2.5 top-2 w-[2px] rounded-full bg-line-strong/80" />

    <div class="space-y-4">
      <div v-for="g in groups" :key="g.groupName" class="relative">
        <!-- 一级分组圆角枝杈 -->
        <span
          class="pointer-events-none absolute -left-2.5 top-4 h-[2px] w-3 rounded-bl-md border-b-2 border-l-2 border-line-strong/80"
        />

        <!-- 一级分组头 -->
        <div class="flex items-center justify-between gap-2 rounded-xl bg-paper-elevated/70 px-3 py-2 transition-colors hover:bg-paper-elevated">
          <button
            type="button"
            class="flex flex-1 items-center gap-2 text-left text-xs font-bold text-ink"
            @click="toggleGroup(g.groupName)"
          >
            <ChevronRight
              class="h-3.5 w-3.5 text-ink-3 transition-transform duration-300"
              :class="isGroupOpen(g.groupName) ? 'rotate-90 text-accent' : ''"
            />
            <span>{{ g.groupName }}</span>
            <span class="rounded-full bg-paper-card px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
              {{ groupCheckedCount(g) }} / {{ g.items.length }}
            </span>
          </button>
          <button
            type="button"
            class="text-[11px] font-semibold text-accent hover:underline"
            @click="toggleWholeGroup(g)"
          >
            {{ groupCheckedCount(g) === g.items.length ? '取消全选' : '全选本组' }}
          </button>
        </div>

        <!-- 子菜单凹槽 + 逐条生长子枝杈 -->
        <div
          v-if="isGroupOpen(g.groupName)"
          class="relative mt-2 ml-3 space-y-1.5 rounded-xl border border-line-weak/70 bg-paper/65 p-2 pl-5 shadow-inner"
        >
          <!-- 子干线 -->
          <div class="pointer-events-none absolute bottom-3 left-2.5 top-2 w-[1.5px] bg-line-strong/70" />

          <div
            v-for="(item, idx) in g.items"
            :key="item.code"
            class="tree-kid-row relative flex items-center"
            :style="{ '--kid-delay': `${idx * 45}ms` }"
          >
            <!-- 圆角子枝杈 + 勾选时朱橙光流高亮 -->
            <span
              class="pointer-events-none absolute -left-2.5 top-1/2 h-3.5 w-3 -translate-y-full rounded-bl-lg border-b-[1.8px] border-l-[1.8px] transition-colors duration-300"
              :class="
                isChecked(item.code)
                  ? 'border-[#ff5a2c] shadow-[0_0_8px_rgba(255,90,44,0.45)]'
                  : 'border-line-strong/70'
              "
            />
            <!-- 末端节点圆点 + 扩散涟漪环 -->
            <span
              class="pointer-events-none relative -ml-0.5 mr-2 flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full border transition-all duration-200"
              :class="
                isChecked(item.code)
                  ? 'border-[#ff5a2c] bg-[#ff5a2c] shadow-[0_0_8px_rgba(255,90,44,0.65)]'
                  : 'border-line-strong bg-paper-card'
              "
            >
              <span
                v-if="litCode === item.code"
                class="tree-ripple pointer-events-none absolute inset-0 rounded-full border border-[#ff5a2c]"
              />
            </span>

            <!-- 菜单药丸按钮 -->
            <button
              type="button"
              class="flex flex-1 cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200"
              :class="
                isChecked(item.code)
                  ? 'bg-gradient-to-b from-[#ff7646] to-[#e2461d] text-white font-semibold shadow-[0_3px_10px_rgba(226,70,29,0.28)]'
                  : 'text-ink-2 hover:bg-paper-elevated hover:text-ink'
              "
              @click="toggleItem(item.code)"
            >
              <span class="truncate">{{ item.name }}</span>
              <span class="flex items-center gap-1.5">
                <code class="text-[10px] opacity-75">{{ item.code }}</code>
                <Check v-if="isChecked(item.code)" class="h-3.5 w-3.5 shrink-0" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tree-kid-row {
  animation: tree-kid-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--kid-delay, 0ms);
}

@keyframes tree-kid-in {
  from {
    opacity: 0;
    transform: translateX(-6px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.tree-ripple {
  animation: tree-ring 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes tree-ring {
  0% {
    transform: scale(1);
    opacity: 0.8;
  }
  100% {
    transform: scale(3.4);
    opacity: 0;
  }
}
</style>
