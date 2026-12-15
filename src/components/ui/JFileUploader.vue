<script setup lang="ts">
import { ref } from 'vue'
import { UploadCloud, FileText, Image as ImageIcon, Film, Music, X, ExternalLink, Loader2 } from 'lucide-vue-next'
import { uploadFile } from '@/api/file'
import { toast } from '@/composables/useToast'

export interface UploadedAttachment {
  id: number
  fileName: string
  fileUrl?: string
  viewUrl?: string
  mimeType?: string
  size?: number
}

const props = withDefaults(
  defineProps<{
    modelValue: UploadedAttachment[]
    bizType?: string
    maxCount?: number
    accept?: string
    hint?: string
  }>(),
  {
    bizType: 'homework',
    maxCount: 9,
    accept: '.jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.mp3,.wav,.m4a,.mp4,.mov',
    hint: '支持 PDF、Word、Excel、PPT、图片、音频/视频，单文件最大 100MB'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: UploadedAttachment[]]
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const uploadingCount = ref(0)

function isImage(item: UploadedAttachment): boolean {
  const mime = (item.mimeType || '').toLowerCase()
  if (mime.startsWith('image/')) return true
  return /\.(png|jpe?g|gif|webp|bmp)$/i.test(item.fileName || '')
}

function fileBadge(item: UploadedAttachment): { label: string; cls: string; kind: 'image' | 'video' | 'audio' | 'doc' } {
  const name = (item.fileName || '').toLowerCase()
  const mime = (item.mimeType || '').toLowerCase()
  if (isImage(item)) return { label: 'IMG', cls: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/25', kind: 'image' }
  if (mime.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/.test(name)) {
    return { label: 'VID', cls: 'bg-purple-500/12 text-purple-700 border-purple-500/25', kind: 'video' }
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg)$/.test(name)) {
    return { label: 'AUD', cls: 'bg-amber-500/12 text-amber-700 border-amber-500/25', kind: 'audio' }
  }
  if (name.endsWith('.pdf')) return { label: 'PDF', cls: 'bg-rose-500/12 text-rose-700 border-rose-500/25', kind: 'doc' }
  if (/\.(docx?)$/.test(name)) return { label: 'DOC', cls: 'bg-sky-500/12 text-sky-700 border-sky-500/25', kind: 'doc' }
  if (/\.(xlsx?|csv)$/.test(name)) return { label: 'XLS', cls: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/25', kind: 'doc' }
  if (/\.(pptx?)$/.test(name)) return { label: 'PPT', cls: 'bg-orange-500/12 text-orange-700 border-orange-500/25', kind: 'doc' }
  return { label: 'FILE', cls: 'bg-paper-elevated text-ink-2 border-line-weak', kind: 'doc' }
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function triggerPick() {
  if (props.modelValue.length >= props.maxCount) {
    toast.warning(`最多上传 ${props.maxCount} 个附件`)
    return
  }
  fileInputRef.value?.click()
}

async function handleFiles(fileList: FileList | File[]) {
  const incoming = Array.from(fileList || [])
  if (!incoming.length) return

  const remain = props.maxCount - props.modelValue.length
  if (remain <= 0) {
    toast.warning(`最多上传 ${props.maxCount} 个附件`)
    return
  }
  const batch = incoming.slice(0, remain)
  if (incoming.length > remain) {
    toast.warning(`超出上限，仅上传前 ${remain} 个文件`)
  }

  const next = [...props.modelValue]
  uploadingCount.value += batch.length
  try {
    for (const f of batch) {
      try {
        const res: any = await uploadFile(f, props.bizType)
        if (res && res.id) {
          next.push({
            id: Number(res.id),
            fileName: res.fileName || f.name,
            fileUrl: res.fileUrl,
            viewUrl: res.viewUrl || res.fileUrl,
            mimeType: res.mimeType || res.contentType || f.type,
            size: res.size ?? res.fileSize ?? f.size
          })
          emit('update:modelValue', [...next])
        }
      } catch {
        // request.ts 已有 toast 提示
      } finally {
        uploadingCount.value = Math.max(0, uploadingCount.value - 1)
      }
    }
  } finally {
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

function onInputChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) handleFiles(input.files)
}

function onDrop(e: DragEvent) {
  dragging.value = false
  if (e.dataTransfer?.files) {
    handleFiles(e.dataTransfer.files)
  }
}

function removeAt(idx: number) {
  const next = [...props.modelValue]
  next.splice(idx, 1)
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="space-y-3">
    <input
      ref="fileInputRef"
      type="file"
      multiple
      :accept="accept"
      class="hidden"
      @change="onInputChange"
    />

    <!-- 拖拽 / 点击上传区 -->
    <div
      role="button"
      tabindex="0"
      class="group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-all"
      :class="dragging
        ? 'border-accent bg-accent/8 scale-[1.01]'
        : 'border-line bg-paper/65 hover:border-accent/60 hover:bg-card-warm/80'"
      @click="triggerPick"
      @keydown.enter.prevent="triggerPick"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <div class="flex h-11 w-11 items-center justify-center rounded-2xl border border-line-weak bg-card text-accent shadow-xs transition-transform duration-200 group-hover:-translate-y-0.5">
        <Loader2 v-if="uploadingCount > 0" class="h-5 w-5 animate-spin" />
        <UploadCloud v-else class="h-5 w-5" />
      </div>
      <div class="mt-2.5 text-xs font-bold text-ink">
        <span v-if="uploadingCount > 0">正在上传 {{ uploadingCount }} 个文件…</span>
        <span v-else>点击选择或拖拽文件到此处上传</span>
      </div>
      <p class="mt-1 text-[11px] text-ink-3">
        {{ hint }}（已上传 {{ modelValue.length }} / {{ maxCount }}）
      </p>
    </div>

    <!-- 已上传文件卡片列表 -->
    <div v-if="modelValue.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <div
        v-for="(item, idx) in modelValue"
        :key="`${item.id}-${idx}`"
        class="group/item flex items-center gap-2.5 rounded-xl border border-line-weak bg-card p-2.5 shadow-2xs transition hover:border-accent/40"
      >
        <!-- 图片缩略图或文件类型图标 -->
        <a
          v-if="isImage(item) && (item.viewUrl || item.fileUrl)"
          :href="item.viewUrl || item.fileUrl"
          target="_blank"
          rel="noreferrer"
          class="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line-weak bg-paper"
        >
          <img :src="item.viewUrl || item.fileUrl" :alt="item.fileName" class="h-full w-full object-cover" />
        </a>
        <div
          v-else
          :class="fileBadge(item).cls"
          class="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border text-[10px] font-black"
        >
          <ImageIcon v-if="fileBadge(item).kind === 'image'" class="h-4 w-4" />
          <Film v-else-if="fileBadge(item).kind === 'video'" class="h-4 w-4" />
          <Music v-else-if="fileBadge(item).kind === 'audio'" class="h-4 w-4" />
          <FileText v-else class="h-4 w-4" />
          <span class="mt-0.5 leading-none">{{ fileBadge(item).label }}</span>
        </div>

        <div class="min-w-0 flex-1">
          <div class="truncate text-xs font-semibold text-ink" :title="item.fileName">
            {{ item.fileName }}
          </div>
          <div class="mt-0.5 flex items-center gap-2 text-[11px] text-ink-3">
            <span v-if="formatSize(item.size)">{{ formatSize(item.size) }}</span>
            <a
              v-if="item.viewUrl || item.fileUrl"
              :href="item.viewUrl || item.fileUrl"
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-0.5 text-accent hover:underline"
              @click.stop
            >
              预览 <ExternalLink class="h-2.5 w-2.5" />
            </a>
          </div>
        </div>

        <button
          type="button"
          class="flex h-6.5 w-6.5 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition hover:bg-sk-red-face hover:text-sk-red"
          title="移除附件"
          @click="removeAt(idx)"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
