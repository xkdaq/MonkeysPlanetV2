<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { apiRequest } from '../api/client';
import { showToast } from '../composables/useToast';

const props = defineProps<{
  modelValue: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const mode = ref<'visual' | 'source'>('visual');
const editorRef = ref<HTMLDivElement | null>(null);
const uploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

function syncFromProp(val: string) {
  if (!editorRef.value) return;
  if (editorRef.value.innerHTML !== (val || '')) {
    editorRef.value.innerHTML = val || '';
  }
}

onMounted(() => {
  syncFromProp(props.modelValue);
});

watch(
  () => props.modelValue,
  (val) => {
    if (mode.value === 'visual') {
      syncFromProp(val);
    }
  },
);

watch(mode, async (next) => {
  if (next === 'visual') {
    await nextTick();
    syncFromProp(props.modelValue);
  }
});

function emitVisualContent() {
  if (!editorRef.value) return;
  emit('update:modelValue', editorRef.value.innerHTML);
}

function exec(command: string, value?: string) {
  editorRef.value?.focus();
  document.execCommand(command, false, value);
  emitVisualContent();
}

function insertLink() {
  const url = window.prompt('请输入链接地址（如 https://...）');
  if (!url || !url.trim()) return;
  exec('createLink', url.trim());
}

async function uploadAndInsertImage(file: File) {
  if (!file.type.startsWith('image/')) {
    showToast('请选择图片文件', 'error');
    return;
  }
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiRequest<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: fd,
    });
    // 拼完整域名路径，确保在独立域名 H5（study.monkeysxu.top）与小程序中都能直接展示
    const fullUrl = /^https?:\/\//i.test(res.url)
      ? res.url
      : `${window.location.origin}${res.url.startsWith('/') ? res.url : `/${res.url}`}`;

    editorRef.value?.focus();
    const imgHtml = `<p><img src="${fullUrl}" style="max-width: 100%; border-radius: 10px;" /></p>`;
    document.execCommand('insertHTML', false, imgHtml);
    emitVisualContent();
    showToast('图片已上传并插入', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '图片上传失败', 'error');
  } finally {
    uploading.value = false;
  }
}

async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = '';
  for (const file of files) {
    await uploadAndInsertImage(file);
  }
}

async function onPaste(e: ClipboardEvent) {
  const items = Array.from(e.clipboardData?.items || []);
  const imageItems = items.filter((item) => item.type.startsWith('image/'));
  if (imageItems.length === 0) return;

  e.preventDefault();
  for (const item of imageItems) {
    const file = item.getAsFile();
    if (file) {
      await uploadAndInsertImage(file);
    }
  }
}

async function onDrop(e: DragEvent) {
  const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
    f.type.startsWith('image/'),
  );
  if (files.length === 0) return;
  e.preventDefault();
  for (const file of files) {
    await uploadAndInsertImage(file);
  }
}
</script>

<template>
  <div class="rounded-2xl border border-[#0B1324]/[0.1] bg-white overflow-hidden focus-within:border-[#2563EB] transition">
    <!-- Toolbar -->
    <div class="px-2.5 py-2 bg-[#F8FAFD] border-b border-[#0B1324]/[0.07] flex flex-wrap items-center justify-between gap-1.5">
      <div v-if="mode === 'visual'" class="flex flex-wrap items-center gap-1">
        <button
          type="button"
          class="rte-btn font-extrabold"
          title="加粗"
          @mousedown.prevent="exec('bold')"
        >
          B
        </button>
        <button
          type="button"
          class="rte-btn italic"
          title="斜体"
          @mousedown.prevent="exec('italic')"
        >
          I
        </button>
        <button
          type="button"
          class="rte-btn underline"
          title="下划线"
          @mousedown.prevent="exec('underline')"
        >
          U
        </button>
        <span class="w-px h-4 bg-[#0B1324]/[0.1] mx-0.5" />
        <button
          type="button"
          class="rte-btn"
          title="小标题"
          @mousedown.prevent="exec('formatBlock', '<h3>')"
        >
          H3
        </button>
        <button
          type="button"
          class="rte-btn"
          title="正文段落"
          @mousedown.prevent="exec('formatBlock', '<p>')"
        >
          正文
        </button>
        <button
          type="button"
          class="rte-btn"
          title="无序列表"
          @mousedown.prevent="exec('insertUnorderedList')"
        >
          • 列表
        </button>
        <button
          type="button"
          class="rte-btn"
          title="插入链接"
          @mousedown.prevent="insertLink"
        >
          链接
        </button>
        <span class="w-px h-4 bg-[#0B1324]/[0.1] mx-0.5" />
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold text-xs cursor-pointer hover:bg-[#DBEAFE] transition disabled:opacity-50"
          :disabled="uploading"
          @mousedown.prevent="fileInputRef?.click()"
        >
          {{ uploading ? '上传中...' : '插入图片' }}
        </button>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          multiple
          class="hidden"
          @change="onFileChange"
        />
        <button
          type="button"
          class="rte-btn text-[#64748B]"
          title="清除选中格式"
          @mousedown.prevent="exec('removeFormat')"
        >
          清格式
        </button>
      </div>
      <div v-else class="text-xs font-semibold text-[#64748B] px-1">
        HTML 源码模式
      </div>

      <!-- Mode Switch -->
      <div class="flex items-center bg-[#EBF1FA] p-0.5 rounded-lg text-xs font-bold shrink-0">
        <button
          type="button"
          class="px-2.5 py-1 rounded-md cursor-pointer transition"
          :class="mode === 'visual' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-[#64748B]'"
          @click="mode = 'visual'"
        >
          可视化
        </button>
        <button
          type="button"
          class="px-2.5 py-1 rounded-md cursor-pointer transition"
          :class="mode === 'source' ? 'bg-white text-[#0B1324] shadow-2xs' : 'text-[#64748B]'"
          @click="mode = 'source'"
        >
          HTML
        </button>
      </div>
    </div>

    <!-- Visual WYSIWYG Area -->
    <div
      v-show="mode === 'visual'"
      ref="editorRef"
      contenteditable="true"
      class="rte-editor min-h-[240px] max-h-[420px] overflow-y-auto p-4 text-[13px] leading-relaxed text-[#0B1324] outline-none"
      :data-placeholder="placeholder || '直接输入资料介绍，支持 Ctrl+V / Cmd+V 粘贴截图或拖拽图片自动上传...'"
      @input="emitVisualContent"
      @paste="onPaste"
      @drop="onDrop"
    />

    <!-- Raw HTML Source Area -->
    <textarea
      v-if="mode === 'source'"
      :value="modelValue"
      rows="10"
      class="w-full p-3.5 text-xs font-mono text-[#334155] bg-[#FAFBFD] outline-none resize-y"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <div class="px-3.5 py-1.5 bg-[#FAFBFD] border-t border-[#0B1324]/[0.06] text-[11px] text-[#94A3B8] flex items-center justify-between">
      <span>支持直接粘贴截图（Cmd+V / Ctrl+V）或拖拽图片上传</span>
      <span v-if="uploading" class="text-[#2563EB] font-bold">正在上传图片...</span>
    </div>
  </div>
</template>

<style scoped>
.rte-btn {
  padding: 4px 8px;
  border-radius: 7px;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.rte-btn:hover {
  background: rgba(11, 19, 36, 0.06);
}

.rte-editor:empty::before {
  content: attr(data-placeholder);
  color: #94a3b8;
  pointer-events: none;
}

.rte-editor :deep(p) {
  margin: 0 0 10px;
}
.rte-editor :deep(h3) {
  font-size: 15px;
  font-weight: 800;
  margin: 12px 0 6px;
  color: #0b1324;
}
.rte-editor :deep(ul) {
  list-style: disc;
  padding-left: 20px;
  margin: 6px 0 10px;
}
.rte-editor :deep(img) {
  max-width: 100% !important;
  height: auto !important;
  border-radius: 10px;
  margin: 8px 0;
  border: 1px solid rgba(11, 19, 36, 0.08);
  display: block;
}
.rte-editor :deep(a) {
  color: #2563eb;
  text-decoration: underline;
}
</style>
