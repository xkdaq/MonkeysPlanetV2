<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { MaterialDetailDTO } from '@mp/shared';
import { fetchMaterialDetail, reportVisit, resolveAssetUrl } from '../api';
import SupportFeedbackModals from '../components/SupportFeedbackModals.vue';
import { showToast } from '../composables/useToast';
import { copyText, pushHistory } from '../utils/storage';
import { getSubjectAccent } from '../utils/subjectAccent';

const route = useRoute();
const router = useRouter();

const loading = ref(true);
const errorText = ref('');
const detail = ref<MaterialDetailDTO | null>(null);
const fallbackModal = ref<{ pan: 'baidu' | 'quark'; url: string; code: string } | null>(null);
const supportOpen = ref(false);
const feedbackOpen = ref(false);

const isHtmlContent = computed(() => {
  const c = detail.value?.content || '';
  return /<\/?[a-z][\s\S]*>/i.test(c);
});

// 基础脚本清洗 + 将相对 /profile/upload/ 图片路径补全为后端完整地址
const safeHtmlContent = computed(() => {
  const raw = detail.value?.content || '';
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(
      /(<img[^>]+src=["'])(\/profile\/upload\/[^"']+)(["'])/gi,
      (_m, p1: string, rel: string, p3: string) => `${p1}${resolveAssetUrl(rel)}${p3}`,
    );
});

function goBack() {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.replace('/');
  }
}

async function onShare() {
  const ok = await copyText(window.location.href);
  showToast(ok ? '已复制资料链接' : '请点击微信右上角分享');
}

async function copyCodeOnly(code: string) {
  if (!code) return;
  const ok = await copyText(code);
  showToast(ok ? `提取码 ${code} 已复制` : '复制失败，请长按手动复制');
}

async function openPan(pan: 'baidu' | 'quark', url: string, code: string | null) {
  if (!detail.value) return;
  reportVisit({
    eventType: pan === 'baidu' ? 'baidu_click' : 'quark_click',
    materialId: detail.value.id,
    materialTitle: detail.value.title,
  });

  if (code) {
    await copyText(code);
  }

  // 微信内经常拦截网盘外链跳转，同时弹出兜底复制弹窗保证 100% 领得到
  const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
  if (isWeChat) {
    fallbackModal.value = { pan, url, code: code || '' };
    return;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
  if (code) {
    showToast(`已复制提取码 ${code}，正在打开网盘`);
  }
}

async function copyFullLink() {
  if (!fallbackModal.value) return;
  const { url, code } = fallbackModal.value;
  const text = code ? `${url} 提取码: ${code}` : url;
  const ok = await copyText(text);
  showToast(ok ? '已复制链接与提取码，打开网盘 App 即可自动识别' : '请长按上方链接复制');
  fallbackModal.value = null;
}

onMounted(async () => {
  const id = Number(route.params.id);
  if (!id || Number.isNaN(id)) {
    errorText.value = '资料参数无效';
    loading.value = false;
    return;
  }

  try {
    const data = await fetchMaterialDetail(id);
    detail.value = data;
    document.title = `${data.title} - 猴哥星球`;
    pushHistory({ id: data.id, title: data.title, subjectName: data.subjectName });
    reportVisit({
      eventType: 'detail_view',
      materialId: data.id,
      materialTitle: data.title,
    });
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '资料加载失败';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="min-h-screen pb-14">
    <!-- Full-Bleed Sticky Glass Top Bar -->
    <header class="sticky top-0 z-30 mp-glass border-b border-[#0B1324]/[0.07]">
      <div class="max-w-[780px] mx-auto px-4 sm:px-6 h-13 flex items-center justify-between">
        <button
          type="button"
          class="text-xs font-bold text-[#0B1324] hover:text-[#2563EB] flex items-center gap-1 cursor-pointer transition"
          @click="goBack"
        >
          <span class="text-base leading-none">‹</span>
          <span>返回资料库</span>
        </button>
        <span class="text-xs font-bold text-[#64748B]">资料详情</span>
        <button
          type="button"
          class="px-3 py-1 rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] cursor-pointer"
          @click="onShare"
        >
          分享
        </button>
      </div>
    </header>

    <div class="max-w-[780px] mx-auto">

    <!-- Loading Skeleton -->
    <div v-if="loading" class="p-4 space-y-4 animate-pulse">
      <div class="h-6 bg-[#EBF1FA] rounded-lg w-4/5" />
      <div class="h-4 bg-[#EBF1FA] rounded-lg w-1/3" />
      <div class="mp-card rounded-2xl p-5 space-y-3">
        <div class="h-4 bg-[#EBF1FA] rounded w-full" />
        <div class="h-4 bg-[#EBF1FA] rounded w-5/6" />
        <div class="h-4 bg-[#EBF1FA] rounded w-3/4" />
      </div>
    </div>

    <!-- Error -->
    <div v-else-if="errorText || !detail" class="p-8 text-center">
      <div class="mp-card rounded-2xl p-8">
        <div class="text-sm font-bold text-[#0B1324]">{{ errorText || '资料不存在或已下架' }}</div>
        <button
          type="button"
          class="mt-4 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
          @click="goBack"
        >
          返回首页
        </button>
      </div>
    </div>

    <!-- Detail Content -->
    <main v-else class="p-4 space-y-4">
      <div class="mp-card rounded-2xl p-4 sm:p-5">
        <div class="flex flex-wrap items-center gap-1.5 mb-2.5">
          <span v-if="detail.isTop === 1" class="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#2563EB] text-white">
            置顶
          </span>
          <span
            v-if="detail.subjectName"
            class="px-2 py-0.5 rounded-md border text-xs font-semibold"
            :style="{
              background: getSubjectAccent(detail.subjectId, detail.subjectName).soft,
              borderColor: getSubjectAccent(detail.subjectId, detail.subjectName).border,
              color: getSubjectAccent(detail.subjectId, detail.subjectName).text,
            }"
          >
            {{ detail.subjectName }}
          </span>
          <span
            v-for="tag in detail.tags"
            :key="tag"
            class="px-2 py-0.5 rounded-md text-xs font-medium bg-[#F8FAFC] border border-[#E5EBF2] text-[#526071]"
          >
            {{ tag }}
          </span>
        </div>
        <h1 class="text-lg sm:text-xl font-bold text-[#0F172A] leading-snug tracking-tight">
          {{ detail.title }}
        </h1>
      </div>

      <!-- Content Card -->
      <section v-if="detail.content" class="mp-card rounded-2xl p-4 sm:p-5 space-y-2.5">
        <div class="text-xs font-bold text-[#0F172A]">资料介绍</div>
        <div v-if="isHtmlContent" class="mp-prose" v-html="safeHtmlContent" />
        <p v-else class="mp-prose whitespace-pre-line">{{ detail.content }}</p>
      </section>

      <!-- Clean Pan Section -->
      <section class="mp-card rounded-2xl p-4 sm:p-5">
        <div class="flex items-center justify-between text-xs pb-3 border-b border-[#EEF2F6]">
          <span class="font-bold text-[#0F172A]">网盘链接</span>
          <span class="text-[#94A3B8]">点击自动复制提取码</span>
        </div>

        <div class="divide-y divide-[#EEF2F6]">
          <div
            v-if="detail.baiduUrl"
            class="py-3.5 first:pt-3.5 last:pb-0 flex items-center gap-3"
          >
            <div class="w-10 h-10 rounded-xl border border-[#D7E6FF] bg-[#EFF5FF] text-[#2563EB] flex items-center justify-center text-sm font-bold shrink-0">
              度
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-[13.5px] font-bold text-[#0F172A]">百度网盘</div>
              <div class="flex items-center gap-1.5 mt-0.5 text-xs">
                <span class="text-[#64748B]">{{ detail.baiduCode ? '提取码' : '无需提取码' }}</span>
                <span
                  v-if="detail.baiduCode"
                  class="px-1.5 py-0.5 rounded bg-[#EFF5FF] text-[#2563EB] font-mono font-bold"
                >
                  {{ detail.baiduCode }}
                </span>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button
                v-if="detail.baiduCode"
                type="button"
                class="h-9 px-3 rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF5] text-[#334155] text-xs font-semibold cursor-pointer active:scale-95 transition"
                @click="copyCodeOnly(detail.baiduCode)"
              >
                复码
              </button>
              <button
                type="button"
                class="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer active:scale-95 transition"
                @click="openPan('baidu', detail.baiduUrl, detail.baiduCode)"
              >
                打开 ›
              </button>
            </div>
          </div>

          <div
            v-if="detail.quarkUrl"
            class="py-3.5 first:pt-3.5 last:pb-0 flex items-center gap-3"
          >
            <div class="w-10 h-10 rounded-xl border border-[#E2DCF7] bg-[#F3F1FC] text-[#5B4B9E] flex items-center justify-center text-sm font-bold shrink-0">
              夸
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-[13.5px] font-bold text-[#0F172A]">夸克网盘</div>
              <div class="flex items-center gap-1.5 mt-0.5 text-xs">
                <span class="text-[#64748B]">{{ detail.quarkCode ? '提取码' : '无需提取码' }}</span>
                <span
                  v-if="detail.quarkCode"
                  class="px-1.5 py-0.5 rounded bg-[#F3F1FC] text-[#5B4B9E] font-mono font-bold"
                >
                  {{ detail.quarkCode }}
                </span>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button
                v-if="detail.quarkCode"
                type="button"
                class="h-9 px-3 rounded-xl bg-[#F3F6FA] hover:bg-[#E6ECF5] text-[#334155] text-xs font-semibold cursor-pointer active:scale-95 transition"
                @click="copyCodeOnly(detail.quarkCode)"
              >
                复码
              </button>
              <button
                type="button"
                class="h-9 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold cursor-pointer active:scale-95 transition"
                @click="openPan('quark', detail.quarkUrl, detail.quarkCode)"
              >
                打开 ›
              </button>
            </div>
          </div>

          <div
            v-if="!detail.baiduUrl && !detail.quarkUrl"
            class="py-6 text-center text-xs text-[#94A3B8]"
          >
            暂未配置网盘链接
          </div>
        </div>
      </section>

      <!-- Link Remark -->
      <div
        v-if="detail.linkRemark"
        class="rounded-2xl px-4 py-3 bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed"
      >
        <span class="font-extrabold">温馨提示：</span>{{ detail.linkRemark }}
      </div>

      <!-- 快捷反馈与客服入口 -->
      <div class="pt-1 flex items-center justify-between gap-2 text-xs text-[#64748B]">
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl bg-white border border-[#0B1324]/[0.07] hover:border-[#2563EB]/30 hover:text-[#2563EB] font-semibold cursor-pointer transition"
          @click="feedbackOpen = true"
        >
          链接失效 / 求资料？点此反馈 ›
        </button>
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer transition"
          @click="supportOpen = true"
        >
          联系客服
        </button>
      </div>
    </main>
    </div>

    <SupportFeedbackModals
      v-model:support-open="supportOpen"
      v-model:feedback-open="feedbackOpen"
      :default-feedback-type="6"
      :prefill-content="detail ? `资料「${detail.title}」链接异常：` : ''"
    />

    <!-- WeChat Intercept Fallback Modal -->
    <div
      v-if="fallbackModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#0B1324]/45 backdrop-blur-[2px]"
      @click="fallbackModal = null"
    >
      <div
        class="w-full max-w-[360px] bg-white rounded-3xl p-5 space-y-3.5 shadow-2xl"
        @click.stop
      >
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-extrabold text-[#0B1324]">
            {{ fallbackModal.pan === 'baidu' ? '百度网盘' : '夸克网盘' }}链接已就绪
          </h3>
          <button
            type="button"
            class="w-7 h-7 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
            @click="fallbackModal = null"
          >
            ×
          </button>
        </div>

        <p class="text-xs text-[#64748B] leading-relaxed">
          <template v-if="fallbackModal.code">
            已复制提取码 <strong class="text-[#2563EB] font-mono">{{ fallbackModal.code }}</strong>。
          </template>
          可先点击「直接尝试打开」；若微信限制跳转，点左侧「复制链接」后打开网盘 App 即可自动识别。
        </p>

        <div class="p-3 rounded-xl bg-[#F5F8FC] text-xs font-mono text-[#334155] break-all select-all">
          {{ fallbackModal.url }}
        </div>

        <div class="flex gap-2 pt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-bold text-[#334155] cursor-pointer transition"
            @click="copyFullLink"
          >
            复制链接
          </button>
          <a
            :href="fallbackModal.url"
            target="_blank"
            rel="noopener noreferrer"
            class="flex-1 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-center text-xs font-bold text-white shadow-xs transition"
          >
            直接尝试打开
          </a>
        </div>
      </div>
    </div>
  </div>
</template>
