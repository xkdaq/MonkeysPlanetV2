<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type {
  MaterialCategoryDTO,
  MaterialListItemDTO,
  MaterialSubjectDTO,
  NoticeItemDTO,
} from '@mp/shared';
import {
  fetchCategories,
  fetchMaterials,
  fetchNotices,
  fetchSubjects,
  fetchSupportConfig,
  reportVisit,
  resolveAssetUrl,
} from '../api';
import BrandLogo from '../components/BrandLogo.vue';
import SupportFeedbackModals from '../components/SupportFeedbackModals.vue';
import { showToast } from '../composables/useToast';
import {
  clearHistory,
  copyText,
  getHistory,
  type HistoryEntry,
} from '../utils/storage';
import { getSubjectAccent } from '../utils/subjectAccent';

defineOptions({ name: 'HomeView' });

const route = useRoute();
const router = useRouter();

const subjects = ref<MaterialSubjectDTO[]>([]);
const categories = ref<MaterialCategoryDTO[]>([]);
const pinnedList = ref<MaterialListItemDTO[]>([]);
const list = ref<MaterialListItemDTO[]>([]);
const notices = ref<NoticeItemDTO[]>([]);
const activeNoticeIndex = ref(0);
const isNoticePaused = ref(false);
let noticeTimer: ReturnType<typeof setInterval> | null = null;

const activeSubjectId = ref<number | undefined>(undefined);
const activeCategoryId = ref<number | undefined>(undefined);
const keyword = ref('');
const submittedKeyword = ref('');

const page = ref(1);
const pageSize = 16;
const total = ref(0);
const loading = ref(false);
const loadingMore = ref(false);
const hasMore = ref(true);

const toolSheetOpen = ref(false);
const supportOpen = ref(false);
const feedbackOpen = ref(false);
const historyItems = ref<HistoryEntry[]>([]);
const pinnedScrollRef = ref<HTMLDivElement | null>(null);
const activePinnedIndex = ref(0);
const loadMoreSentinel = ref<HTMLDivElement | null>(null);
let observer: IntersectionObserver | null = null;
let autoScrollTimer: ReturnType<typeof setInterval> | null = null;
let resumeTimer: ReturnType<typeof setTimeout> | null = null;
let isPinnedPaused = false;

const officialAccountName = ref(import.meta.env.VITE_OFFICIAL_ACCOUNT_NAME || '猴子考研');

const showPinnedCarousel = computed(
  () => !submittedKeyword.value && !activeCategoryId.value && pinnedList.value.length > 0,
);

let reqSeq = 0;

async function loadPinned() {
  try {
    const res = await fetchMaterials({
      subjectId: activeSubjectId.value,
      isTop: 1,
      page: 1,
      pageSize: 10,
    });
    pinnedList.value = res.list;
    activePinnedIndex.value = 0;
    await nextTick();
    if (pinnedScrollRef.value) {
      pinnedScrollRef.value.scrollTo({ left: 0 });
    }
    startPinnedAutoScroll();
  } catch {
    pinnedList.value = [];
    stopPinnedAutoScroll();
  }
}

async function loadMaterials(refresh = true) {
  const seq = ++reqSeq;
  if (refresh) {
    page.value = 1;
    loading.value = true;
  } else {
    if (loadingMore.value || !hasMore.value) return;
    loadingMore.value = true;
    page.value += 1;
  }

  try {
    const shouldExcludeTop = !submittedKeyword.value && !activeCategoryId.value;
    const res = await fetchMaterials({
      subjectId: activeSubjectId.value,
      categoryId: activeCategoryId.value,
      isTop: shouldExcludeTop ? 0 : undefined,
      keyword: submittedKeyword.value || undefined,
      page: page.value,
      pageSize,
    });

    if (seq !== reqSeq) return;

    list.value = refresh ? res.list : [...list.value, ...res.list];
    total.value = res.total;
    hasMore.value = list.value.length < res.total;
  } catch (err) {
    if (seq === reqSeq) {
      showToast(err instanceof Error ? err.message : '加载失败，请稍后重试');
    }
  } finally {
    if (seq === reqSeq) {
      loading.value = false;
      loadingMore.value = false;
      void nextTick().then(() => setupSentinelObserver());
    }
  }
}

function syncUrlQuery() {
  const query: Record<string, string> = {};
  if (activeSubjectId.value) query.subjectId = String(activeSubjectId.value);
  if (activeCategoryId.value) query.categoryId = String(activeCategoryId.value);
  if (submittedKeyword.value) query.q = submittedKeyword.value;
  void router.replace({ path: '/', query });
}

async function selectSubject(subjectId?: number) {
  if (activeSubjectId.value === subjectId) return;
  activeSubjectId.value = subjectId;
  activeCategoryId.value = undefined;
  syncUrlQuery();

  if (subjectId) {
    categories.value = await fetchCategories(subjectId).catch(() => []);
  } else {
    categories.value = [];
  }

  await Promise.all([loadPinned(), loadMaterials(true)]);
}

async function selectCategory(categoryId?: number) {
  if (activeCategoryId.value === categoryId) return;
  activeCategoryId.value = categoryId;
  syncUrlQuery();
  await loadMaterials(true);
}

async function onSearchSubmit() {
  submittedKeyword.value = keyword.value.trim();
  syncUrlQuery();
  if (submittedKeyword.value) {
    reportVisit({ eventType: 'search', pagePath: `/?q=${encodeURIComponent(submittedKeyword.value)}` });
  }
  await loadMaterials(true);
}

async function clearSearch() {
  keyword.value = '';
  if (submittedKeyword.value) {
    submittedKeyword.value = '';
    syncUrlQuery();
    await Promise.all([loadPinned(), loadMaterials(true)]);
  }
}

function getPinnedStepWidth(): number {
  const el = pinnedScrollRef.value;
  if (!el) return 264;
  const firstCard = el.firstElementChild as HTMLElement | null;
  return firstCard ? firstCard.offsetWidth + 12 : 264;
}

function updateActivePinnedIndex() {
  const el = pinnedScrollRef.value;
  if (!el || pinnedList.value.length === 0) return;
  const step = getPinnedStepWidth();
  const maxIdx = Math.max(0, pinnedList.value.length - 1);
  // 滚到底时高亮最后一张
  if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
    activePinnedIndex.value = maxIdx;
    return;
  }
  activePinnedIndex.value = Math.min(maxIdx, Math.max(0, Math.round(el.scrollLeft / step)));
}

function scrollPinnedTo(index: number) {
  const el = pinnedScrollRef.value;
  if (!el) return;
  const step = getPinnedStepWidth();
  activePinnedIndex.value = index;
  el.scrollTo({ left: index * step, behavior: 'smooth' });
  pausePinnedTemporarily();
}

function scrollPinned(direction: -1 | 1) {
  const el = pinnedScrollRef.value;
  if (!el) return;
  const step = getPinnedStepWidth();
  const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
  const atStart = el.scrollLeft <= 4;
  if (direction === 1 && atEnd) {
    el.scrollTo({ left: 0, behavior: 'smooth' });
  } else if (direction === -1 && atStart) {
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  } else {
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  }
  pausePinnedTemporarily();
}

function stopPinnedAutoScroll() {
  if (autoScrollTimer) {
    clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
  if (resumeTimer) {
    clearTimeout(resumeTimer);
    resumeTimer = null;
  }
}

function pausePinnedAutoScroll() {
  isPinnedPaused = true;
  if (resumeTimer) {
    clearTimeout(resumeTimer);
    resumeTimer = null;
  }
}

function pausePinnedTemporarily(delayMs = 4500) {
  isPinnedPaused = true;
  if (resumeTimer) clearTimeout(resumeTimer);
  resumeTimer = setTimeout(() => {
    isPinnedPaused = false;
  }, delayMs);
}

function startPinnedAutoScroll() {
  stopPinnedAutoScroll();
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  if (pinnedList.value.length <= 1) return;

  isPinnedPaused = false;
  autoScrollTimer = setInterval(() => {
    if (isPinnedPaused || document.hidden || !showPinnedCarousel.value) return;
    const el = pinnedScrollRef.value;
    if (!el) return;
    // 内容未超出可视宽度（无需滚动）时不强行滚
    if (el.scrollWidth <= el.clientWidth + 6) return;

    const step = getPinnedStepWidth();
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 10;
    if (atEnd) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
      activePinnedIndex.value = 0;
    } else {
      el.scrollTo({ left: el.scrollLeft + step, behavior: 'smooth' });
    }
  }, 3600);
}

function goDetail(id: number) {
  router.push(`/material/${id}`);
}

function openTools() {
  historyItems.value = getHistory();
  toolSheetOpen.value = true;
}

async function copyOfficialAccount() {
  const name = officialAccountName.value || '猴子考研';
  const ok = await copyText(name);
  showToast(ok ? `已复制公众号「${name}」，去微信搜一搜关注吧` : `微信搜索公众号「${name}」`);
}

async function shareSite() {
  const ok = await copyText(window.location.href);
  showToast(ok ? '已复制资料库链接，快分享给研友吧' : '请直接点击微信右上角分享');
  toolSheetOpen.value = false;
}

function onClearHistory() {
  clearHistory();
  historyItems.value = [];
  showToast('已清除本机浏览记录');
}

function formatDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
}

function setupSentinelObserver() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (!hasMore.value || !loadMoreSentinel.value || typeof IntersectionObserver === 'undefined') {
    return;
  }
  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (entry?.isIntersecting && hasMore.value && !loading.value && !loadingMore.value) {
        void loadMaterials(false);
      }
    },
    { rootMargin: '220px 0px' },
  );
  observer.observe(loadMoreSentinel.value);
}

function stopNoticeCarousel() {
  if (noticeTimer) {
    clearInterval(noticeTimer);
    noticeTimer = null;
  }
}

function startNoticeCarousel() {
  stopNoticeCarousel();
  if (notices.value.length <= 1) return;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  noticeTimer = setInterval(() => {
    if (isNoticePaused.value || document.hidden || notices.value.length <= 1) return;
    activeNoticeIndex.value = (activeNoticeIndex.value + 1) % notices.value.length;
  }, 3600);
}

onMounted(async () => {
  reportVisit({ eventType: 'page_view' });

  // 从 URL 查询参数恢复上次选中的科目 / 分类 / 关键词（刷新或直链返回同样保留）
  const qSub = Number(route.query.subjectId);
  const qCat = Number(route.query.categoryId);
  const qKw = typeof route.query.q === 'string' ? route.query.q.trim() : '';
  if (qSub > 0) activeSubjectId.value = qSub;
  if (qCat > 0) activeCategoryId.value = qCat;
  if (qKw) {
    keyword.value = qKw;
    submittedKeyword.value = qKw;
  }

  const [subList, catList, noticeList, supportCfg] = await Promise.all([
    fetchSubjects().catch(() => []),
    activeSubjectId.value ? fetchCategories(activeSubjectId.value).catch(() => []) : Promise.resolve([]),
    fetchNotices().catch(() => []),
    fetchSupportConfig().catch(() => null),
  ]);
  subjects.value = subList;
  categories.value = catList;
  notices.value = noticeList;
  if (supportCfg?.officialAccount) {
    officialAccountName.value = supportCfg.officialAccount;
  }
  activeNoticeIndex.value = 0;
  startNoticeCarousel();
  await Promise.all([loadPinned(), loadMaterials(true)]);
});

onActivated(() => {
  document.title = '猴哥星球 · 考研资料库';
  void nextTick().then(() => {
    setupSentinelObserver();
    startPinnedAutoScroll();
    startNoticeCarousel();
  });
});

onDeactivated(() => {
  observer?.disconnect();
  observer = null;
  stopPinnedAutoScroll();
  stopNoticeCarousel();
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  stopPinnedAutoScroll();
  stopNoticeCarousel();
});
</script>

<template>
  <div class="min-h-screen pb-14">
    <!-- Full-Bleed Sticky Clean Header -->
    <header class="sticky top-0 z-30 mp-glass border-b border-[#E8EEF5]">
      <div class="max-w-[1040px] mx-auto px-4 sm:px-6 pt-3 pb-0">
        <!-- Row 1: Brand + Search + Quick Actions -->
        <div class="flex items-center justify-between gap-3 pb-2">
          <button
            type="button"
            class="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            @click="selectSubject(undefined); clearSearch()"
          >
            <BrandLogo :size="30" class="rounded-xl" />
            <div class="text-left">
              <div class="text-[15px] font-bold tracking-tight text-[#0F172A] leading-none">
                猴哥星球
              </div>
              <div class="hidden sm:block text-[11px] text-[#94A3B8] mt-0.5">
                考研免费资料库
              </div>
            </div>
          </button>

          <form
            class="flex-1 max-w-[460px] bg-[#F3F6FA] hover:bg-[#ECF1F8] focus-within:bg-white focus-within:border-[#2563EB]/35 border border-transparent rounded-full px-3.5 h-9 flex items-center gap-2 transition"
            @submit.prevent="onSearchSubmit"
          >
            <svg class="w-4 h-4 text-[#94A3B8] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              v-model="keyword"
              type="search"
              placeholder="搜索考研资料、名师或科目"
              class="w-full bg-transparent text-xs sm:text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
            />
            <button
              v-if="keyword"
              type="button"
              class="text-[#94A3B8] hover:text-[#334155] text-xs px-1 cursor-pointer"
              @click="clearSearch"
            >
              ✕
            </button>
          </form>

          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              class="h-8.5 px-3 rounded-full bg-[#EFF6FF] hover:bg-[#E0ECFF] text-[#2563EB] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition"
              title="客服与反馈"
              aria-label="客服与反馈"
              @click="supportOpen = true"
            >
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
              <span>客服</span>
            </button>

            <button
              type="button"
              class="w-8.5 h-8.5 rounded-full bg-[#F3F6FA] hover:bg-[#E6ECF5] text-[#475569] flex items-center justify-center cursor-pointer transition"
              title="浏览历史与分享"
              aria-label="浏览历史与分享"
              @click="openTools"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Row 2: Crisp Native Underline Subject Tabs -->
        <nav class="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            class="relative py-2.5 text-[13.5px] sm:text-[14px] whitespace-nowrap transition cursor-pointer shrink-0"
            :class="
              activeSubjectId === undefined
                ? 'font-bold text-[#2563EB]'
                : 'font-medium text-[#64748B] hover:text-[#0F172A]'
            "
            @click="selectSubject(undefined)"
          >
            <span>全部</span>
            <span
              v-if="activeSubjectId === undefined"
              class="absolute left-1/2 -translate-x-1/2 bottom-0 w-5 h-[2.5px] rounded-full bg-[#2563EB]"
            />
          </button>
          <button
            v-for="sub in subjects"
            :key="sub.id"
            type="button"
            class="relative py-2.5 text-[13.5px] sm:text-[14px] whitespace-nowrap transition cursor-pointer shrink-0"
            :class="
              activeSubjectId === sub.id
                ? 'font-bold text-[#2563EB]'
                : 'font-medium text-[#64748B] hover:text-[#0F172A]'
            "
            @click="selectSubject(sub.id)"
          >
            <span>{{ sub.name }}</span>
            <span
              v-if="activeSubjectId === sub.id"
              class="absolute left-1/2 -translate-x-1/2 bottom-0 w-5 h-[2.5px] rounded-full bg-[#2563EB]"
            />
          </button>
        </nav>
      </div>
    </header>

    <!-- 轻通栏淡蓝公告条（去厚卡片边框与呼吸圆点） -->
    <div
      v-if="notices.length > 0"
      class="bg-gradient-to-r from-[#EEF4FF] to-[#F5F8FF] border-b border-[#E2ECFF]"
      @mouseenter="isNoticePaused = true"
      @mouseleave="isNoticePaused = false"
    >
      <div class="max-w-[1040px] mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 text-xs">
        <span class="px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-semibold shrink-0">公告</span>
        <div class="flex-1 min-w-0 relative h-5 overflow-hidden flex items-center">
          <Transition name="notice-flip">
            <div
              :key="notices[activeNoticeIndex]?.id ?? activeNoticeIndex"
              class="absolute inset-0 flex items-center"
            >
              <span class="font-medium text-[#1E293B] truncate">
                {{ notices[activeNoticeIndex]?.content }}
              </span>
            </div>
          </Transition>
        </div>
        <span
          v-if="notices.length > 1"
          class="text-[11px] text-[#64748B] mp-tabular-nums shrink-0"
        >
          {{ activeNoticeIndex + 1 }}/{{ notices.length }}
        </span>
      </div>
    </div>

    <!-- Main Container -->
    <main class="max-w-[1040px] mx-auto px-4 sm:px-6">
      <!-- Secondary Category Pills -->
      <div
        v-if="categories.length > 0"
        class="pt-3.5 flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer"
          :class="
            activeCategoryId === undefined
              ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#D7E6FF]'
              : 'bg-white border border-[#E5EBF2] text-[#64748B] hover:text-[#0F172A]'
          "
          @click="selectCategory(undefined)"
        >
          全部分类
        </button>
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer"
          :class="
            activeCategoryId === cat.id
              ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#D7E6FF]'
              : 'bg-white border border-[#E5EBF2] text-[#64748B] hover:text-[#0F172A]'
          "
          @click="selectCategory(cat.id)"
        >
          {{ cat.name }}
        </button>
      </div>

      <!-- Top Pinned Horizontal Carousel (去蓝竖条、气泡和顶边彩线，改克制冰蓝柔光卡) -->
      <section v-if="showPinnedCarousel" class="pt-5">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-baseline gap-2">
            <h2 class="text-[15px] font-bold text-[#0F172A] tracking-tight">置顶精选</h2>
            <span v-if="pinnedList.length > 1" class="text-xs text-[#94A3B8] mp-tabular-nums">
              {{ activePinnedIndex + 1 }} / {{ pinnedList.length }}
            </span>
          </div>

          <!-- Desktop Scroll Controls (超过 1 条时才显示) -->
          <div v-if="pinnedList.length > 1" class="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              class="w-7 h-7 rounded-full bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#2563EB] flex items-center justify-center text-sm cursor-pointer transition"
              aria-label="向左滑动"
              @click="scrollPinned(-1)"
            >
              ‹
            </button>
            <button
              type="button"
              class="w-7 h-7 rounded-full bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#2563EB] flex items-center justify-center text-sm cursor-pointer transition"
              aria-label="向右滑动"
              @click="scrollPinned(1)"
            >
              ›
            </button>
          </div>
        </div>

        <div
          ref="pinnedScrollRef"
          class="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-0 -mx-4 px-4 sm:mx-0 sm:px-0"
          @scroll.passive="updateActivePinnedIndex"
          @mouseenter="pausePinnedAutoScroll"
          @mouseleave="pausePinnedTemporarily(1800)"
          @touchstart.passive="pausePinnedAutoScroll"
          @touchend.passive="pausePinnedTemporarily(4500)"
        >
          <article
            v-for="item in pinnedList"
            :key="item.id"
            class="mp-pinned-card w-[256px] sm:w-[276px] shrink-0 snap-start rounded-2xl p-4 cursor-pointer flex flex-col justify-between group"
            @click="goDetail(item.id)"
          >
            <div>
              <div class="flex items-center justify-between gap-2 mb-2.5">
                <span
                  class="inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold"
                  :style="{
                    background: getSubjectAccent(item.subjectId, item.subjectName).soft,
                    borderColor: getSubjectAccent(item.subjectId, item.subjectName).border,
                    color: getSubjectAccent(item.subjectId, item.subjectName).text,
                  }"
                >
                  {{ item.subjectName || '精选推荐' }}
                </span>

                <div class="flex items-center gap-1 shrink-0">
                  <span
                    v-if="item.hasBaidu"
                    class="w-5 h-5 rounded-md border border-[#D7E6FF] bg-[#EFF5FF] text-[#2563EB] inline-flex items-center justify-center text-[11px] font-semibold"
                    title="支持百度网盘"
                  >
                    度
                  </span>
                  <span
                    v-if="item.hasQuark"
                    class="w-5 h-5 rounded-md border border-[#E2DCF7] bg-[#F3F1FC] text-[#5B4B9E] inline-flex items-center justify-center text-[11px] font-semibold"
                    title="支持夸克网盘"
                  >
                    夸
                  </span>
                </div>
              </div>

              <h3 class="text-[14.5px] font-bold text-[#0F172A] group-hover:text-[#2563EB] leading-snug line-clamp-2 transition-colors">
                {{ item.title }}
              </h3>
            </div>

            <div class="flex items-center justify-between mt-3.5 text-xs">
              <span class="text-[#64748B] truncate">
                {{ item.categoryName || '持续更新中' }}
              </span>
              <span class="font-semibold text-[#2563EB] shrink-0 group-hover:translate-x-0.5 transition-transform">
                去领取 ›
              </span>
            </div>
          </article>
        </div>

        <!-- Pinned Pagination Indicator Dots -->
        <div
          v-if="pinnedList.length > 1"
          class="flex items-center justify-center gap-1.5 pt-2.5"
        >
          <button
            v-for="(item, idx) in pinnedList"
            :key="item.id"
            type="button"
            class="h-1.5 rounded-full transition-all duration-300 cursor-pointer"
            :class="
              activePinnedIndex === idx
                ? 'w-4 bg-[#2563EB]'
                : 'w-1.5 bg-[#CBD5E1] hover:bg-[#94A3B8]'
            "
            :aria-label="`切换到第 ${idx + 1} 条置顶资料`"
            @click="scrollPinnedTo(idx)"
          />
        </div>
      </section>

      <!-- Main Resource Feed (手机纯白通栏细分割线 / 桌面优雅双列平面卡，去重复首字方块) -->
      <section class="pt-6">
        <div class="flex items-baseline justify-between mb-3">
          <div class="flex items-baseline gap-2">
            <h2 class="text-[15px] font-bold text-[#0F172A] tracking-tight">
              {{ submittedKeyword ? `“${submittedKeyword}”的搜索结果` : '全部资料' }}
            </h2>
            <span class="text-xs text-[#94A3B8] mp-tabular-nums">共 {{ total }} 份</span>
          </div>
          <button
            v-if="submittedKeyword || activeSubjectId || activeCategoryId"
            type="button"
            class="text-xs font-semibold text-[#2563EB] cursor-pointer hover:underline"
            @click="selectSubject(undefined); clearSearch()"
          >
            重置筛选
          </button>
        </div>

        <!-- Skeleton Loading -->
        <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="n in 6"
            :key="n"
            class="mp-card rounded-2xl p-4 animate-pulse space-y-2.5"
          >
            <div class="h-4 bg-[#EBF1FA] rounded-md w-4/5" />
            <div class="h-3 bg-[#EBF1FA] rounded-md w-2/5" />
          </div>
        </div>

        <!-- Empty State -->
        <div
          v-else-if="list.length === 0 && !showPinnedCarousel"
          class="mp-card rounded-2xl py-16 px-6 text-center"
        >
          <div class="text-sm font-bold text-[#0F172A]">暂无相关资料</div>
          <p class="text-xs text-[#64748B] mt-1">换个关键词或切换其他科目试试看</p>
          <button
            v-if="submittedKeyword || activeSubjectId"
            type="button"
            class="mt-4 px-4 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-bold cursor-pointer"
            @click="selectSubject(undefined); clearSearch()"
          >
            查看全部资料
          </button>
        </div>

        <!-- Responsive Feed: Mobile unified clean list / Desktop 2-col crisp grid -->
        <template v-else>
          <div class="bg-white rounded-2xl border border-[#E5ECF4] divide-y divide-[#EEF2F6] md:bg-transparent md:border-0 md:rounded-none md:divide-y-0 md:grid md:grid-cols-2 md:gap-3 overflow-hidden md:overflow-visible">
            <article
              v-for="item in list"
              :key="item.id"
              class="px-4 py-3.5 cursor-pointer flex items-center gap-3 hover:bg-[#F8FAFD] md:bg-white md:border md:border-[#E5ECF4] md:rounded-2xl md:p-4 md:shadow-[0_1px_4px_rgba(15,23,42,0.025)] md:hover:bg-white md:hover:border-[#2563EB]/30 md:hover:shadow-[0_8px_22px_rgba(37,99,235,0.06)] transition group"
              @click="goDetail(item.id)"
            >
              <!-- 仅真实上传封面图时显示缩略图，彻底告别千篇一律的首字大方块 -->
              <img
                v-if="item.coverImage"
                :src="resolveAssetUrl(item.coverImage)"
                alt=""
                loading="lazy"
                class="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#E8EEF5]"
              />

              <!-- Title + Morandi Tags -->
              <div class="flex-1 min-w-0">
                <h3 class="text-[14.5px] font-semibold text-[#0F172A] group-hover:text-[#2563EB] leading-snug line-clamp-2 transition-colors">
                  <span
                    v-if="item.isTop === 1"
                    class="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-[#EFF5FF] text-[#2563EB] text-[11px] font-semibold align-middle"
                  >
                    置顶
                  </span>
                  {{ item.title }}
                </h3>

                <div class="flex flex-nowrap items-center gap-1.5 mt-2 overflow-hidden">
                  <span
                    v-if="item.subjectName"
                    class="px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 whitespace-nowrap"
                    :style="{
                      background: getSubjectAccent(item.subjectId, item.subjectName).soft,
                      borderColor: getSubjectAccent(item.subjectId, item.subjectName).border,
                      color: getSubjectAccent(item.subjectId, item.subjectName).text,
                    }"
                  >
                    {{ item.subjectName }}
                  </span>
                  <span
                    v-if="item.categoryName"
                    class="px-2 py-0.5 rounded-md border border-[#E5EBF2] bg-[#F8FAFC] text-[#526071] text-[11px] font-medium min-w-0 truncate"
                  >
                    {{ item.categoryName }}
                  </span>
                  <span
                    v-if="formatDate(item.createTime)"
                    class="text-[11px] text-[#94A3B8] shrink-0 whitespace-nowrap mp-tabular-nums ml-0.5"
                  >
                    {{ formatDate(item.createTime) }}
                  </span>
                </div>
              </div>

              <!-- Right Morandi Pan Badges -->
              <div class="flex items-center gap-1.5 shrink-0 self-center">
                <span
                  v-if="item.hasBaidu"
                  class="w-5 h-5 rounded-md border border-[#D7E6FF] bg-[#EFF5FF] text-[#2563EB] inline-flex items-center justify-center text-[11px] font-semibold"
                  title="支持百度网盘"
                >
                  度
                </span>
                <span
                  v-if="item.hasQuark"
                  class="w-5 h-5 rounded-md border border-[#E2DCF7] bg-[#F3F1FC] text-[#5B4B9E] inline-flex items-center justify-center text-[11px] font-semibold"
                  title="支持夸克网盘"
                >
                  夸
                </span>
                <span class="text-[#CBD5E1] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition text-base leading-none">
                  ›
                </span>
              </div>
            </article>
          </div>

          <!-- Infinite Scroll Sentinel (触底自动加载更多) -->
          <div ref="loadMoreSentinel" class="pt-6 pb-2 text-center">
            <div
              v-if="loadingMore"
              class="inline-flex items-center gap-2 text-xs font-semibold text-[#64748B]"
            >
              <span class="w-3.5 h-3.5 rounded-full border-2 border-[#2563EB]/25 border-t-[#2563EB] animate-spin" />
              <span>正在加载更多资料...</span>
            </div>
            <p v-else-if="hasMore" class="text-xs text-[#94A3B8]">
              上拉加载更多资料
            </p>
            <p v-else-if="list.length > 0" class="text-xs text-[#94A3B8]">
              — 已展示全部 {{ total }} 份资料 —
            </p>
          </div>
        </template>
      </section>
    </main>

    <!-- Local History & Share Bottom Sheet -->
    <div
      v-if="toolSheetOpen"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1324]/40 backdrop-blur-[2px] sm:p-4"
      @click="toolSheetOpen = false"
    >
      <div
        class="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-7 sm:pb-5 max-h-[78vh] overflow-y-auto space-y-4 shadow-2xl"
        @click.stop
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <BrandLogo :size="26" />
            <span class="text-sm font-extrabold text-[#0B1324]">猴哥星球 · 快捷工具</span>
          </div>
          <button
            type="button"
            class="w-7 h-7 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
            @click="toolSheetOpen = false"
          >
            ×
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2.5 text-xs">
          <button
            type="button"
            class="p-3.5 rounded-2xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-left font-bold cursor-pointer transition"
            @click="shareSite"
          >
            <div>分享本站给研友</div>
            <div class="font-normal opacity-80 mt-0.5">一键复制资料库链接</div>
          </button>
          <button
            type="button"
            class="p-3.5 rounded-2xl bg-[#F5F8FC] hover:bg-[#EBF1FA] text-[#334155] text-left cursor-pointer transition"
            @click="copyOfficialAccount"
          >
            <div class="font-bold text-[#0B1324]">公众号防走丢</div>
            <div class="text-[#64748B] mt-0.5">点击复制「{{ officialAccountName }}」</div>
          </button>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-extrabold text-[#0B1324]">最近浏览 ({{ historyItems.length }})</span>
            <button
              v-if="historyItems.length > 0"
              type="button"
              class="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
              @click="onClearHistory"
            >
              清空记录
            </button>
          </div>

          <div v-if="historyItems.length === 0" class="py-8 text-center text-xs text-[#94A3B8]">
            还没有浏览记录，去看看资料吧
          </div>

          <div v-else class="divide-y divide-[#0B1324]/[0.06]">
            <button
              v-for="h in historyItems"
              :key="h.id"
              type="button"
              class="w-full py-2.5 text-left flex items-center justify-between gap-2 hover:text-[#2563EB] cursor-pointer transition"
              @click="toolSheetOpen = false; goDetail(h.id)"
            >
              <span class="text-xs font-bold truncate">{{ h.title }}</span>
              <span v-if="h.subjectName" class="text-xs text-[#2563EB] shrink-0">{{ h.subjectName }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    <!-- 客服与反馈弹窗 -->
    <SupportFeedbackModals
      v-model:support-open="supportOpen"
      v-model:feedback-open="feedbackOpen"
    />
  </div>
</template>
