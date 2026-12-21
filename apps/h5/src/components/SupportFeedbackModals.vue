<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import type { SupportConfigDTO } from '@mp/shared';
import { fetchSupportConfig, resolveAssetUrl, submitFeedback } from '../api';
import { showToast } from '../composables/useToast';
import { copyText } from '../utils/storage';

const props = defineProps<{
  supportOpen: boolean;
  feedbackOpen: boolean;
  defaultFeedbackType?: number;
  prefillContent?: string;
}>();

const emit = defineEmits<{
  (e: 'update:supportOpen', val: boolean): void;
  (e: 'update:feedbackOpen', val: boolean): void;
}>();

const support = ref<SupportConfigDTO>({
  wechatId: '',
  qrcodeUrl: '',
  officialAccount: '猴子考研',
  email: 'monkeys.xu@qq.com',
  tip: '遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。',
});
let supportLoaded = false;

const FEEDBACK_TYPES = [
  { label: '链接失效', value: 6 },
  { label: '求资料', value: 5 },
  { label: '内容错误', value: 2 },
  { label: '功能建议', value: 1 },
  { label: '其他问题', value: 4 },
];

const form = reactive({
  feedbackType: 6,
  content: '',
  contact: '',
});
const submitting = ref(false);

watch(
  () => props.supportOpen,
  async (open) => {
    if (open && !supportLoaded) {
      supportLoaded = true;
      support.value = await fetchSupportConfig().catch(() => support.value);
    }
  },
);

let lastPrefill = '';

watch(
  () => props.feedbackOpen,
  (open) => {
    if (open) {
      form.feedbackType = props.defaultFeedbackType ?? 6;
      const nextPrefill = props.prefillContent || '';
      if (nextPrefill && (!form.content.trim() || form.content === lastPrefill)) {
        form.content = nextPrefill;
      }
      lastPrefill = nextPrefill;
    }
  },
);

async function copyField(val: string, label: string) {
  if (!val) return;
  const ok = await copyText(val);
  showToast(ok ? `已复制${label}：${val}` : `请手动复制：${val}`);
}

async function onSubmitFeedback() {
  const content = form.content.trim();
  if (!content) {
    showToast('请先描述一下问题或想要的资料');
    return;
  }
  const typeObj = FEEDBACK_TYPES.find((t) => t.value === form.feedbackType) || FEEDBACK_TYPES[0]!;
  submitting.value = true;
  try {
    await submitFeedback({
      feedbackType: form.feedbackType,
      title: typeObj.label,
      content,
      contact: form.contact.trim() || undefined,
    });
    showToast('反馈已提交，感谢你的支持！');
    form.content = '';
    form.contact = '';
    emit('update:feedbackOpen', false);
  } catch (err) {
    showToast(err instanceof Error ? err.message : '提交失败，请稍后重试');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <!-- 客服弹窗 -->
  <div
    v-if="supportOpen"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1324]/45 backdrop-blur-[2px] sm:p-4"
    @click="emit('update:supportOpen', false)"
  >
    <div
      class="w-full max-w-[400px] bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-7 sm:pb-6 space-y-4 shadow-2xl"
      @click.stop
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
            </svg>
          </span>
          <span class="text-sm font-extrabold text-[#0B1324]">联系客服</span>
        </div>
        <button
          type="button"
          class="w-7 h-7 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
          @click="emit('update:supportOpen', false)"
        >
          ×
        </button>
      </div>

      <p v-if="support.tip" class="text-xs text-[#64748B] leading-relaxed">
        {{ support.tip }}
      </p>

      <!-- 客服二维码（后台上传后自动展示） -->
      <div v-if="support.qrcodeUrl" class="flex flex-col items-center py-2">
        <img
          :src="resolveAssetUrl(support.qrcodeUrl)"
          alt="客服微信二维码"
          class="w-44 h-44 rounded-2xl object-contain border border-[#0B1324]/[0.08] p-1.5 bg-white shadow-xs"
        />
        <span class="text-xs text-[#64748B] mt-2">微信长按识别或扫一扫添加客服</span>
      </div>

      <!-- 快捷联系卡片 -->
      <div class="space-y-2 text-xs">
        <div
          v-if="support.wechatId"
          class="p-3 rounded-2xl bg-[#F5F8FC] flex items-center justify-between gap-2"
        >
          <div>
            <div class="text-[#94A3B8]">客服微信号</div>
            <div class="font-extrabold text-[#0B1324] mt-0.5">{{ support.wechatId }}</div>
          </div>
          <button
            type="button"
            class="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer shrink-0"
            @click="copyField(support.wechatId, '微信号')"
          >
            复制
          </button>
        </div>

        <div
          v-if="support.officialAccount"
          class="p-3 rounded-2xl bg-[#F5F8FC] flex items-center justify-between gap-2"
        >
          <div>
            <div class="text-[#94A3B8]">微信公众号</div>
            <div class="font-extrabold text-[#0B1324] mt-0.5">{{ support.officialAccount }}</div>
          </div>
          <button
            type="button"
            class="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer shrink-0"
            @click="copyField(support.officialAccount, '公众号')"
          >
            复制
          </button>
        </div>

        <div
          v-if="support.email"
          class="p-3 rounded-2xl bg-[#F5F8FC] flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="text-[#94A3B8]">联系邮箱</div>
            <div class="font-bold text-[#0B1324] mt-0.5 truncate">{{ support.email }}</div>
          </div>
          <button
            type="button"
            class="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer shrink-0"
            @click="copyField(support.email, '邮箱')"
          >
            复制
          </button>
        </div>
      </div>

      <button
        type="button"
        class="w-full py-2.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-xs font-bold cursor-pointer transition"
        @click="emit('update:supportOpen', false); emit('update:feedbackOpen', true)"
      >
        直接提交在线反馈 ›
      </button>
    </div>
  </div>

  <!-- 反馈弹窗 -->
  <div
    v-if="feedbackOpen"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1324]/45 backdrop-blur-[2px] sm:p-4"
    @click="emit('update:feedbackOpen', false)"
  >
    <div
      class="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-7 sm:pb-6 space-y-4 shadow-2xl"
      @click.stop
    >
      <div class="flex items-center justify-between">
        <span class="text-sm font-extrabold text-[#0B1324]">意见反馈 / 补链求资料</span>
        <button
          type="button"
          class="w-7 h-7 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
          @click="emit('update:feedbackOpen', false)"
        >
          ×
        </button>
      </div>

      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="t in FEEDBACK_TYPES"
          :key="t.value"
          type="button"
          class="px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer"
          :class="
            form.feedbackType === t.value
              ? 'bg-[#2563EB] text-white shadow-2xs'
              : 'bg-[#F1F5FA] text-[#64748B] hover:text-[#0B1324]'
          "
          @click="form.feedbackType = t.value"
        >
          {{ t.label }}
        </button>
      </div>

      <div class="space-y-3 text-xs">
        <textarea
          v-model="form.content"
          rows="4"
          maxlength="1000"
          placeholder="请描述失效的资料名称、想求的考研资料或遇到的问题，越具体处理越快~"
          class="w-full p-3.5 rounded-2xl bg-[#F5F8FC] border border-[#0B1324]/[0.09] text-[#0B1324] placeholder:text-[#94A3B8] outline-none focus:border-[#2563EB] focus:bg-white transition resize-none"
        />

        <input
          v-model="form.contact"
          type="text"
          maxlength="100"
          placeholder="联系方式：微信 / QQ / 邮箱（选填，方便补好通知你）"
          class="w-full h-10 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.09] text-[#0B1324] placeholder:text-[#94A3B8] outline-none focus:border-[#2563EB] focus:bg-white transition"
        />
      </div>

      <button
        type="button"
        :disabled="submitting || !form.content.trim()"
        class="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer shadow-xs transition"
        @click="onSubmitFeedback"
      >
        {{ submitting ? '正在提交...' : '提交反馈' }}
      </button>
    </div>
  </div>
</template>
