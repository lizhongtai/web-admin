<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading2,
  Heading3,
  Highlighter,
  Palette,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Quote,
  Minus,
  Link2,
  ImagePlus,
  Loader2,
  Undo2,
  Redo2,
  Eraser,
  Sparkles,
  Eye,
  Pencil
} from 'lucide-vue-next'
import { sanitizeRichHtml } from '@/utils/sanitize'
import { uploadFile } from '@/api/file'
import { toast } from '@/composables/useToast'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    placeholder?: string
    minHeight?: number | string
    quickChips?: string[]
    /** 'full' 用于教务公告等长文编辑，'compact' 用于作业评语等轻量富文本 */
    mode?: 'full' | 'compact'
  }>(),
  {
    modelValue: '',
    placeholder: '写下具体的批改评语，支持加粗、高亮与重点标注…',
    minHeight: 96,
    quickChips: () => ['思路清晰', '书写工整', '进步明显', '细节很到位', '注意审题订正'],
    mode: 'compact'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const TEXT_COLORS = [
  { label: '默认墨色', value: '#1f2328' },
  { label: '陶土红', value: '#c85a32' },
  { label: '警示红', value: '#dc2626' },
  { label: '湖水蓝', value: '#0284c7' },
  { label: '松针绿', value: '#15803d' },
  { label: '琥珀金', value: '#b45309' }
]

const editorRef = ref<HTMLDivElement | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const uploadingImage = ref(false)
const focused = ref(false)
const previewMode = ref(false)
const colorMenuOpen = ref(false)
let lastEmitted = ''

const plainCharCount = computed(() => {
  const text = (props.modelValue || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
  return text.length
})

const safePreviewHtml = computed(() => sanitizeRichHtml(props.modelValue || ''))

const minHeightStyle = computed(() =>
  typeof props.minHeight === 'number' ? `${props.minHeight}px` : props.minHeight
)

function syncFromProp(val: string) {
  const el = editorRef.value
  if (!el) return
  const clean = sanitizeRichHtml(val || '')
  if (clean === lastEmitted && el.innerHTML === clean) return
  if (el.innerHTML !== clean) {
    el.innerHTML = clean
  }
}

onMounted(() => {
  syncFromProp(props.modelValue || '')
})

watch(
  () => props.modelValue,
  (val) => {
    if ((val || '') !== lastEmitted) {
      syncFromProp(val || '')
    }
  }
)

watch(previewMode, (isPreview) => {
  if (!isPreview) {
    window.setTimeout(() => syncFromProp(props.modelValue || ''), 0)
  }
})

function emitCurrent() {
  const el = editorRef.value
  if (!el) return
  const raw = el.innerHTML
  const isEmpty = !el.textContent?.trim() && !raw.includes('<img')
  const out = isEmpty ? '' : sanitizeRichHtml(raw)
  lastEmitted = out
  emit('update:modelValue', out)
}

function exec(cmd: string, value?: string) {
  if (previewMode.value) previewMode.value = false
  editorRef.value?.focus()
  try {
    document.execCommand(cmd, false, value)
  } catch {
    // ignore unsupported command
  }
  colorMenuOpen.value = false
  emitCurrent()
}

function insertLink() {
  if (previewMode.value) previewMode.value = false
  editorRef.value?.focus()
  const url = window.prompt('请输入链接地址（以 https:// 开头）：', 'https://')
  if (!url || !url.trim()) return
  const trimmed = url.trim()
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) return
  exec('createLink', trimmed)
}

function triggerImageUpload() {
  if (uploadingImage.value) return
  if (previewMode.value) previewMode.value = false
  imageInputRef.value?.click()
}

async function handleImagePicked(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    toast.warning('请选择图片文件')
    return
  }
  uploadingImage.value = true
  try {
    const res = (await uploadFile(file, 'notice')) as { viewUrl?: string; fileUrl?: string; fileName?: string }
    const url = res?.viewUrl || res?.fileUrl
    if (!url) {
      toast.error('图片上传未返回可用地址')
      return
    }
    editorRef.value?.focus()
    exec('insertImage', url)
    toast.success('图片已插入')
  } catch {
    toast.error('图片上传失败，请稍后重试')
  } finally {
    uploadingImage.value = false
  }
}

function insertChip(text: string) {
  const el = editorRef.value
  if (!el) return
  if (previewMode.value) previewMode.value = false
  el.focus()
  const currentText = el.textContent?.trim() || ''
  const sep = currentText ? '，' : ''
  try {
    document.execCommand('insertText', false, `${sep}${text}`)
  } catch {
    el.innerHTML = sanitizeRichHtml(`${el.innerHTML}${sep}${text}`)
  }
  emitCurrent()
}
</script>

<template>
  <div
    class="overflow-hidden rounded-xl border transition-colors"
    :class="focused ? 'border-accent bg-card ring-[3px] ring-accent/14' : 'border-line bg-card/85'"
  >
    <!-- 富文本工具栏 -->
    <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-line-hair bg-paper/75 px-2.5 py-1.5">
      <div class="flex flex-wrap items-center gap-0.5">
        <template v-if="mode === 'full'">
          <button
            type="button"
            title="撤销"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('undo')"
          >
            <Undo2 class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="重做"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('redo')"
          >
            <Redo2 class="h-3.5 w-3.5" />
          </button>
          <span class="mx-1 h-4 w-px bg-line-weak" />
          <button
            type="button"
            title="正文段落"
            class="inline-flex h-7 cursor-pointer items-center justify-center rounded-md px-1.5 text-[11px] font-semibold text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('formatBlock', 'P')"
          >
            正文
          </button>
          <button
            type="button"
            title="二级标题"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('formatBlock', 'H2')"
          >
            <Heading2 class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="三级标题"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('formatBlock', 'H3')"
          >
            <Heading3 class="h-3.5 w-3.5" />
          </button>
          <span class="mx-1 h-4 w-px bg-line-weak" />
        </template>

        <button
          type="button"
          title="加粗"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('bold')"
        >
          <Bold class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="斜体"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('italic')"
        >
          <Italic class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="下划线"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('underline')"
        >
          <Underline class="h-3.5 w-3.5" />
        </button>
        <button
          v-if="mode === 'full'"
          type="button"
          title="删除线"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('strikeThrough')"
        >
          <Strikethrough class="h-3.5 w-3.5" />
        </button>

        <!-- 文字颜色选择器 -->
        <div v-if="mode === 'full'" class="relative">
          <button
            type="button"
            title="文字颜色"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="colorMenuOpen = !colorMenuOpen"
          >
            <Palette class="h-3.5 w-3.5" />
          </button>
          <div
            v-if="colorMenuOpen"
            class="absolute top-8 left-0 z-20 flex items-center gap-1.5 rounded-xl border border-line-weak bg-card p-1.5 shadow-lg"
          >
            <button
              v-for="c in TEXT_COLORS"
              :key="c.value"
              type="button"
              :title="c.label"
              class="h-5 w-5 cursor-pointer rounded-full border border-black/10 transition-transform hover:scale-110"
              :style="{ backgroundColor: c.value }"
              @mousedown.prevent="exec('foreColor', c.value)"
            />
          </div>
        </div>

        <button
          type="button"
          title="重点高亮"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('hiliteColor', '#fef08a')"
        >
          <Highlighter class="h-3.5 w-3.5" />
        </button>

        <span class="mx-1 h-4 w-px bg-line-weak" />

        <button
          type="button"
          title="无序列表"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('insertUnorderedList')"
        >
          <List class="h-3.5 w-3.5" />
        </button>
        <button
          v-if="mode === 'full'"
          type="button"
          title="有序列表"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('insertOrderedList')"
        >
          <ListOrdered class="h-3.5 w-3.5" />
        </button>

        <template v-if="mode === 'full'">
          <span class="mx-1 h-4 w-px bg-line-weak" />
          <button
            type="button"
            title="左对齐"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('justifyLeft')"
          >
            <AlignLeft class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="居中对齐"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('justifyCenter')"
          >
            <AlignCenter class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="右对齐"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('justifyRight')"
          >
            <AlignRight class="h-3.5 w-3.5" />
          </button>
          <span class="mx-1 h-4 w-px bg-line-weak" />
          <button
            type="button"
            title="引用块"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('formatBlock', 'BLOCKQUOTE')"
          >
            <Quote class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="插入分割线"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="exec('insertHorizontalRule')"
          >
            <Minus class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="插入链接"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
            @mousedown.prevent="insertLink"
          >
            <Link2 class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="上传并插入图片"
            :disabled="uploadingImage"
            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink disabled:opacity-50"
            @mousedown.prevent="triggerImageUpload"
          >
            <Loader2 v-if="uploadingImage" class="h-3.5 w-3.5 animate-spin text-accent" />
            <ImagePlus v-else class="h-3.5 w-3.5" />
          </button>
          <input
            ref="imageInputRef"
            type="file"
            accept="image/*"
            class="hidden"
            @change="handleImagePicked"
          />
        </template>

        <button
          type="button"
          title="清除格式"
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-2 transition hover:bg-card hover:text-ink"
          @mousedown.prevent="exec('removeFormat')"
        >
          <Eraser class="h-3.5 w-3.5" />
        </button>
      </div>

      <button
        v-if="mode === 'full'"
        type="button"
        class="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-line-weak bg-card px-2 text-[11px] font-medium text-ink-2 transition hover:border-accent/40 hover:text-accent"
        @click="previewMode = !previewMode"
      >
        <Pencil v-if="previewMode" class="h-3 w-3" />
        <Eye v-else class="h-3 w-3" />
        {{ previewMode ? '返回编辑' : '排版预览' }}
      </button>
    </div>

    <!-- 快捷评语条 -->
    <div
      v-if="quickChips && quickChips.length"
      class="flex flex-wrap items-center gap-1.5 border-b border-line-hair bg-paper/40 px-2.5 py-1.5"
    >
      <span class="inline-flex items-center gap-1 text-[11px] text-ink-3">
        <Sparkles class="h-3 w-3 text-accent" /> 快捷词
      </span>
      <button
        v-for="chip in quickChips"
        :key="chip"
        type="button"
        class="cursor-pointer rounded-full border border-line-weak bg-card px-2 py-0.5 text-[11px] text-ink-2 transition hover:border-accent/40 hover:text-accent"
        @click="insertChip(chip)"
      >
        + {{ chip }}
      </button>
    </div>

    <!-- 编辑区 / 预览区 -->
    <div
      v-if="previewMode"
      class="rich-editor-content px-3.5 py-3 text-[13.5px] leading-relaxed text-ink"
      :style="{ minHeight: minHeightStyle }"
      v-html="safePreviewHtml || '<p class=\'text-ink-3\'>暂无正文内容</p>'"
    />
    <div
      v-else
      ref="editorRef"
      contenteditable="true"
      class="rich-editor-content px-3.5 py-3 text-[13.5px] leading-relaxed text-ink outline-none"
      :style="{ minHeight: minHeightStyle }"
      :data-placeholder="placeholder"
      @focus="focused = true"
      @blur="focused = false; colorMenuOpen = false; emitCurrent()"
      @input="emitCurrent"
    />

    <!-- 底部状态栏（长文模式） -->
    <div
      v-if="mode === 'full'"
      class="flex items-center justify-between border-t border-line-hair bg-paper/45 px-3 py-1.5 text-[11px] text-ink-3"
    >
      <span>支持标题、列表、对齐、重点标色、插图与超链接</span>
      <span class="num-tabular">{{ plainCharCount }} 字</span>
    </div>
  </div>
</template>

<style scoped>
.rich-editor-content:empty::before {
  content: attr(data-placeholder);
  color: var(--color-ink-3);
  pointer-events: none;
}

.rich-editor-content :deep(h2) {
  font-size: 1.125rem;
  font-weight: 700;
  margin: 0.5rem 0 0.35rem;
}

.rich-editor-content :deep(h3) {
  font-size: 1rem;
  font-weight: 700;
  margin: 0.45rem 0 0.3rem;
}

.rich-editor-content :deep(ul) {
  list-style: disc;
  padding-left: 1.35rem;
  margin: 0.35rem 0;
}

.rich-editor-content :deep(ol) {
  list-style: decimal;
  padding-left: 1.35rem;
  margin: 0.35rem 0;
}

.rich-editor-content :deep(blockquote) {
  border-left: 3px solid var(--color-accent);
  padding-left: 0.75rem;
  margin: 0.45rem 0;
  color: var(--color-ink-2);
}

.rich-editor-content :deep(a) {
  color: var(--color-accent);
  text-decoration: underline;
}

.rich-editor-content :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 0.75rem;
  margin: 0.5rem 0;
}

.rich-editor-content :deep(hr) {
  border: 0;
  border-top: 1px solid var(--color-line-weak);
  margin: 0.75rem 0;
}
</style>
