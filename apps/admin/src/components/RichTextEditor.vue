<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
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
const expanded = ref(false);
const stageRef = ref<HTMLDivElement | null>(null);
const editorRef = ref<HTMLDivElement | null>(null);
const uploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

// 选中图片与浮动控制状态
const selectedImg = ref<HTMLImageElement | null>(null);
const imgBox = reactive({
  visible: false,
  top: 0,
  left: 0,
  width: 0,
  height: 0,
  align: 'left' as 'left' | 'center' | 'right',
  widthLabel: '',
});

const TEXT_COLORS = [
  { label: '默认黑', value: '#0F172A' },
  { label: '克莱因蓝', value: '#2563EB' },
  { label: '重点红', value: '#DC2626' },
  { label: '暖橙色', value: '#EA580C' },
  { label: '翡翠绿', value: '#059669' },
  { label: '柔和灰', value: '#64748B' },
];

const colorMenuOpen = ref(false);
let dragging = false;
let dragStartX = 0;
let dragStartWidth = 0;

function syncFromProp(val: string) {
  if (!editorRef.value) return;
  if (editorRef.value.innerHTML !== (val || '')) {
    editorRef.value.innerHTML = val || '';
    clearSelectedImage();
  }
}

onMounted(() => {
  syncFromProp(props.modelValue);
  window.addEventListener('resize', updateImageOverlay);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateImageOverlay);
  window.removeEventListener('mousemove', onResizeMove);
  window.removeEventListener('mouseup', onResizeEnd);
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
  clearSelectedImage();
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
  colorMenuOpen.value = false;
  editorRef.value?.focus();
  document.execCommand(command, false, value);
  emitVisualContent();
  updateImageOverlay();
}

function setParagraphAlign(align: 'left' | 'center' | 'right') {
  // 如果当前正选中图片，点对齐按钮也直接对齐该图片
  if (selectedImg.value) {
    setImageAlign(align);
    return;
  }
  const cmdMap = {
    left: 'justifyLeft',
    center: 'justifyCenter',
    right: 'justifyRight',
  };
  exec(cmdMap[align]);
}

function applyTextColor(color: string) {
  exec('foreColor', color);
}

function applyHighlight() {
  exec('hiliteColor', '#FEF08A');
}

function insertDivider() {
  exec('insertHTML', '<hr style="border:none;border-top:1px solid #E2E8F0;margin:14px 0;" /><p><br></p>');
}

function insertLink() {
  const url = window.prompt('请输入链接地址（如 https://...）');
  if (!url || !url.trim()) return;
  exec('createLink', url.trim());
}

// =====================================================================
// 图片选中、对齐与拖拽缩放
// =====================================================================
function detectImgAlign(img: HTMLImageElement): 'left' | 'center' | 'right' {
  const ml = img.style.marginLeft;
  const mr = img.style.marginRight;
  const parentAlign = img.parentElement?.style?.textAlign || '';
  if ((ml === 'auto' && mr === 'auto') || parentAlign === 'center') return 'center';
  if ((ml === 'auto' && (mr === '0px' || mr === '0')) || parentAlign === 'right') return 'right';
  return 'left';
}

function updateImageOverlay() {
  const img = selectedImg.value;
  const stage = stageRef.value;
  const editor = editorRef.value;
  if (!img || !stage || !editor || !editor.contains(img)) {
    imgBox.visible = false;
    return;
  }
  const stageRect = stage.getBoundingClientRect();
  const imgRect = img.getBoundingClientRect();
  const editorRect = editor.getBoundingClientRect();

  // 如果图片滚出了编辑区可视区域，隐藏浮动框
  if (imgRect.bottom < editorRect.top + 4 || imgRect.top > editorRect.bottom - 4) {
    imgBox.visible = false;
    return;
  }

  imgBox.visible = true;
  imgBox.top = imgRect.top - stageRect.top;
  imgBox.left = imgRect.left - stageRect.left;
  imgBox.width = imgRect.width;
  imgBox.height = imgRect.height;
  imgBox.align = detectImgAlign(img);
  imgBox.widthLabel = img.style.width || `${Math.round(imgRect.width)}px`;
}

function selectImage(img: HTMLImageElement) {
  selectedImg.value = img;
  updateImageOverlay();
}

function clearSelectedImage() {
  selectedImg.value = null;
  imgBox.visible = false;
}

function onEditorClick(e: MouseEvent) {
  colorMenuOpen.value = false;
  const target = e.target as HTMLElement | null;
  if (target && target.tagName === 'IMG') {
    selectImage(target as HTMLImageElement);
  } else {
    clearSelectedImage();
  }
}

function setImageAlign(align: 'left' | 'center' | 'right') {
  const img = selectedImg.value;
  if (!img) return;
  img.style.display = 'block';
  img.style.marginTop = '10px';
  img.style.marginBottom = '10px';
  if (align === 'center') {
    img.style.marginLeft = 'auto';
    img.style.marginRight = 'auto';
  } else if (align === 'right') {
    img.style.marginLeft = 'auto';
    img.style.marginRight = '0';
  } else {
    img.style.marginLeft = '0';
    img.style.marginRight = 'auto';
  }
  emitVisualContent();
  void nextTick().then(updateImageOverlay);
}

function setImageWidth(widthSpec: string) {
  const img = selectedImg.value;
  if (!img) return;
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  if (widthSpec === 'auto') {
    img.style.removeProperty('width');
  } else {
    img.style.width = widthSpec;
  }
  emitVisualContent();
  void nextTick().then(updateImageOverlay);
}

function stepImageWidth(deltaPx: number) {
  const img = selectedImg.value;
  const editor = editorRef.value;
  if (!img || !editor) return;
  const maxWidth = Math.max(200, editor.clientWidth - 32);
  const current = Math.round(img.getBoundingClientRect().width);
  const next = Math.min(maxWidth, Math.max(60, current + deltaPx));
  setImageWidth(`${next}px`);
}

function deleteSelectedImage() {
  const img = selectedImg.value;
  if (!img) return;
  img.remove();
  clearSelectedImage();
  emitVisualContent();
}

function onResizeStart(e: MouseEvent) {
  const img = selectedImg.value;
  if (!img) return;
  e.preventDefault();
  e.stopPropagation();
  dragging = true;
  dragStartX = e.clientX;
  dragStartWidth = img.getBoundingClientRect().width;
  window.addEventListener('mousemove', onResizeMove);
  window.addEventListener('mouseup', onResizeEnd);
}

function onResizeMove(e: MouseEvent) {
  if (!dragging || !selectedImg.value || !editorRef.value) return;
  const maxWidth = Math.max(200, editorRef.value.clientWidth - 32);
  const delta = e.clientX - dragStartX;
  // 居中对齐时左右同时变化，乘以 1.4 手感更跟手
  const factor = imgBox.align === 'center' ? 1.4 : 1;
  const nextWidth = Math.min(maxWidth, Math.max(60, Math.round(dragStartWidth + delta * factor)));
  selectedImg.value.style.width = `${nextWidth}px`;
  selectedImg.value.style.maxWidth = '100%';
  selectedImg.value.style.height = 'auto';
  updateImageOverlay();
}

function onResizeEnd() {
  if (!dragging) return;
  dragging = false;
  window.removeEventListener('mousemove', onResizeMove);
  window.removeEventListener('mouseup', onResizeEnd);
  emitVisualContent();
  updateImageOverlay();
}

// =====================================================================
// 上传与插入图片
// =====================================================================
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
    const fullUrl = /^https?:\/\//i.test(res.url)
      ? res.url
      : `${window.location.origin}${res.url.startsWith('/') ? res.url : `/${res.url}`}`;

    editorRef.value?.focus();
    const imgHtml = `<p><img src="${fullUrl}" style="display:block;max-width:100%;height:auto;margin:10px auto;border-radius:10px;" /></p>`;
    document.execCommand('insertHTML', false, imgHtml);
    emitVisualContent();
    showToast('图片已插入，点击图片可居中或拖拽缩放', 'success');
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
  <div
    class="rounded-2xl border border-[#0B1324]/[0.1] bg-white overflow-hidden focus-within:border-[#2563EB] transition"
    :class="expanded ? 'fixed inset-4 sm:inset-8 z-[60] flex flex-col shadow-2xl' : ''"
  >
    <!-- Toolbar -->
    <div class="px-2.5 py-2 bg-[#F8FAFD] border-b border-[#0B1324]/[0.07] flex flex-wrap items-center justify-between gap-1.5 shrink-0">
      <div v-if="mode === 'visual'" class="flex flex-wrap items-center gap-0.5">
        <!-- 撤销 / 重做 -->
        <button type="button" class="rte-btn" title="撤销" @mousedown.prevent="exec('undo')">↶</button>
        <button type="button" class="rte-btn" title="重做" @mousedown.prevent="exec('redo')">↷</button>
        <span class="rte-sep" />

        <!-- 基础样式 -->
        <button type="button" class="rte-btn font-extrabold" title="加粗" @mousedown.prevent="exec('bold')">B</button>
        <button type="button" class="rte-btn italic" title="斜体" @mousedown.prevent="exec('italic')">I</button>
        <button type="button" class="rte-btn underline" title="下划线" @mousedown.prevent="exec('underline')">U</button>

        <!-- 文字颜色下拉 -->
        <div class="relative">
          <button
            type="button"
            class="rte-btn font-bold"
            title="文字颜色"
            @mousedown.prevent="colorMenuOpen = !colorMenuOpen"
          >
            <span class="border-b-2 border-[#2563EB] leading-none">A</span>
          </button>
          <div
            v-if="colorMenuOpen"
            class="absolute left-0 top-full mt-1 z-30 p-2 rounded-xl bg-white border border-[#0B1324]/[0.1] shadow-lg flex items-center gap-1.5"
          >
            <button
              v-for="c in TEXT_COLORS"
              :key="c.value"
              type="button"
              class="w-5 h-5 rounded-full border border-black/10 cursor-pointer hover:scale-110 transition"
              :style="{ background: c.value }"
              :title="c.label"
              @mousedown.prevent="applyTextColor(c.value)"
            />
            <button
              type="button"
              class="px-1.5 py-0.5 rounded bg-[#FEF08A] text-[#854D0E] text-[10px] font-bold cursor-pointer"
              title="荧光黄高亮"
              @mousedown.prevent="applyHighlight"
            >
              高亮
            </button>
          </div>
        </div>
        <span class="rte-sep" />

        <!-- 标题与段落 -->
        <button type="button" class="rte-btn" title="大标题" @mousedown.prevent="exec('formatBlock', '<h2>')">H2</button>
        <button type="button" class="rte-btn" title="小标题" @mousedown.prevent="exec('formatBlock', '<h3>')">H3</button>
        <button type="button" class="rte-btn" title="正文段落" @mousedown.prevent="exec('formatBlock', '<p>')">正文</button>
        <button type="button" class="rte-btn" title="引用块" @mousedown.prevent="exec('formatBlock', '<blockquote>')">引用</button>
        <span class="rte-sep" />

        <!-- 对齐方式（文字与选中图片通用） -->
        <button type="button" class="rte-btn" title="左对齐" @mousedown.prevent="setParagraphAlign('left')">左对齐</button>
        <button type="button" class="rte-btn" title="居中对齐" @mousedown.prevent="setParagraphAlign('center')">居中</button>
        <button type="button" class="rte-btn" title="右对齐" @mousedown.prevent="setParagraphAlign('right')">右对齐</button>
        <span class="rte-sep" />

        <!-- 列表与插入 -->
        <button type="button" class="rte-btn" title="无序列表" @mousedown.prevent="exec('insertUnorderedList')">• 列表</button>
        <button type="button" class="rte-btn" title="有序列表" @mousedown.prevent="exec('insertOrderedList')">1. 列表</button>
        <button type="button" class="rte-btn" title="分割线" @mousedown.prevent="insertDivider">分割线</button>
        <button type="button" class="rte-btn" title="插入链接" @mousedown.prevent="insertLink">链接</button>
        <span class="rte-sep" />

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
        <button type="button" class="rte-btn text-[#64748B]" title="清除格式" @mousedown.prevent="exec('removeFormat')">清格式</button>
      </div>
      <div v-else class="text-xs font-semibold text-[#64748B] px-1">
        HTML 源码模式
      </div>

      <!-- Right Controls: Mode Switch + Expand -->
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="rte-btn text-[#475569] font-semibold"
          :title="expanded ? '退出全屏编辑' : '放大编辑区域'"
          @click="expanded = !expanded; $nextTick(updateImageOverlay)"
        >
          {{ expanded ? '收起' : '放大' }}
        </button>
        <div class="flex items-center bg-[#EBF1FA] p-0.5 rounded-lg text-xs font-bold">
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
    </div>

    <!-- Visual WYSIWYG Stage (with Image Resize & Alignment Overlay) -->
    <div
      v-show="mode === 'visual'"
      ref="stageRef"
      class="relative"
      :class="expanded ? 'flex-1 min-h-0 flex flex-col' : ''"
    >
      <div
        ref="editorRef"
        contenteditable="true"
        class="rte-editor overflow-y-auto p-4 text-[13.5px] leading-relaxed text-[#0B1324] outline-none"
        :class="expanded ? 'flex-1 min-h-0' : 'min-h-[260px] max-h-[460px]'"
        :data-placeholder="placeholder || '直接输入资料介绍，支持粘贴截图、拖拽上传图片；点击图片可居中与缩放...'"
        @input="emitVisualContent(); updateImageOverlay()"
        @click="onEditorClick"
        @scroll="updateImageOverlay"
        @paste="onPaste"
        @drop="onDrop"
      />

      <!-- 选中图片的蓝框、拖拽手柄与浮动操作条 -->
      <template v-if="imgBox.visible">
        <div
          class="pointer-events-none absolute z-20 border-2 border-[#2563EB] rounded-lg"
          :style="{
            top: `${imgBox.top}px`,
            left: `${imgBox.left}px`,
            width: `${imgBox.width}px`,
            height: `${imgBox.height}px`,
          }"
        >
          <!-- 右侧中点拖拽缩放手柄（长图不用滚到底也能直接拖） -->
          <div
            class="pointer-events-auto absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-8 rounded-full bg-[#2563EB] border-2 border-white shadow cursor-ew-resize"
            title="按住左右拖动放大/缩小图片"
            @mousedown="onResizeStart"
          />
          <!-- 右下角拖拽缩放手柄 -->
          <div
            class="pointer-events-auto absolute -right-2 -bottom-2 w-4 h-4 rounded-md bg-[#2563EB] border-2 border-white shadow cursor-nwse-resize"
            title="按住拖动放大/缩小图片"
            @mousedown="onResizeStart"
          />
          <!-- 尺寸实时浮标 -->
          <div class="absolute right-1.5 top-1.5 px-1.5 py-0.5 rounded bg-[#0B1324]/75 text-white text-[10px] font-mono">
            {{ Math.round(imgBox.width) }} × {{ Math.round(imgBox.height) }}
          </div>
        </div>

        <!-- 图片浮动控制栏（始终钳制在编辑区可视范围内，长图不跑偏） -->
        <div
          class="absolute z-30 flex flex-wrap items-center gap-1 px-2 py-1.5 rounded-xl bg-[#0B1324]/92 text-white text-[11px] font-semibold shadow-xl backdrop-blur-sm"
          :style="{
            top: `${Math.min(
              Math.max(8, imgBox.top > 48 ? imgBox.top - 44 : imgBox.top + 8),
              Math.max(8, (stageRef?.clientHeight || 320) - 48),
            )}px`,
            left: `${Math.max(8, Math.min(imgBox.left, (stageRef?.clientWidth || 500) - 380))}px`,
          }"
          @mousedown.prevent
        >
          <button
            type="button"
            class="img-tool-btn"
            :class="imgBox.align === 'left' ? 'active' : ''"
            @click="setImageAlign('left')"
          >
            居左
          </button>
          <button
            type="button"
            class="img-tool-btn"
            :class="imgBox.align === 'center' ? 'active' : ''"
            @click="setImageAlign('center')"
          >
            居中
          </button>
          <button
            type="button"
            class="img-tool-btn"
            :class="imgBox.align === 'right' ? 'active' : ''"
            @click="setImageAlign('right')"
          >
            居右
          </button>
          <span class="w-px h-3.5 bg-white/20 mx-0.5" />
          <button type="button" class="img-tool-btn" title="缩小 40px" @click="stepImageWidth(-40)">−</button>
          <button type="button" class="img-tool-btn" title="放大 40px" @click="stepImageWidth(40)">+</button>
          <button type="button" class="img-tool-btn" @click="setImageWidth('35%')">35%</button>
          <button type="button" class="img-tool-btn" @click="setImageWidth('60%')">60%</button>
          <button type="button" class="img-tool-btn" @click="setImageWidth('80%')">80%</button>
          <button type="button" class="img-tool-btn" @click="setImageWidth('100%')">满宽</button>
          <button type="button" class="img-tool-btn" @click="setImageWidth('auto')">原图</button>
          <span class="w-px h-3.5 bg-white/20 mx-0.5" />
          <button
            type="button"
            class="px-1.5 py-0.5 rounded bg-[#DC2626]/85 hover:bg-[#DC2626] text-white cursor-pointer"
            @click="deleteSelectedImage"
          >
            删除
          </button>
        </div>
      </template>
    </div>

    <!-- Raw HTML Source Area -->
    <textarea
      v-if="mode === 'source'"
      :value="modelValue"
      rows="12"
      class="w-full p-3.5 text-xs font-mono text-[#334155] bg-[#FAFBFD] outline-none resize-y"
      :class="expanded ? 'flex-1 min-h-0' : ''"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <div class="px-3.5 py-1.5 bg-[#FAFBFD] border-t border-[#0B1324]/[0.06] text-[11px] text-[#94A3B8] flex items-center justify-between shrink-0">
      <span>点击图片可一键居中、选比例或拖动右下角缩放 · 支持 Cmd+V 粘贴截图</span>
      <span v-if="uploading" class="text-[#2563EB] font-bold">正在上传图片...</span>
    </div>
  </div>
</template>

<style scoped>
.rte-btn {
  padding: 4px 7px;
  border-radius: 7px;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.rte-btn:hover {
  background: rgba(11, 19, 36, 0.06);
}
.rte-sep {
  display: inline-block;
  width: 1px;
  height: 15px;
  background: rgba(11, 19, 36, 0.1);
  margin: 0 3px;
}

.img-tool-btn {
  padding: 2px 6px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.85);
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.img-tool-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}
.img-tool-btn.active {
  background: #2563eb;
  color: #ffffff;
}

.rte-editor:empty::before {
  content: attr(data-placeholder);
  color: #94a3b8;
  pointer-events: none;
}

.rte-editor :deep(p) {
  margin: 0 0 10px;
}
.rte-editor :deep(h2) {
  font-size: 17px;
  font-weight: 800;
  margin: 14px 0 8px;
  color: #0b1324;
}
.rte-editor :deep(h3) {
  font-size: 15px;
  font-weight: 800;
  margin: 12px 0 6px;
  color: #0b1324;
}
.rte-editor :deep(blockquote) {
  margin: 10px 0;
  padding: 8px 12px;
  border-left: 3px solid #2563eb;
  background: #f4f7fb;
  border-radius: 0 8px 8px 0;
  color: #475569;
}
.rte-editor :deep(ul) {
  list-style: disc;
  padding-left: 20px;
  margin: 6px 0 10px;
}
.rte-editor :deep(ol) {
  list-style: decimal;
  padding-left: 20px;
  margin: 6px 0 10px;
}
.rte-editor :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 10px;
  margin-top: 8px;
  margin-bottom: 8px;
  border: 1px solid rgba(11, 19, 36, 0.08);
  cursor: pointer;
  display: block;
}
.rte-editor :deep(a) {
  color: #2563eb;
  text-decoration: underline;
}
</style>
