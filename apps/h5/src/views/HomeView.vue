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

// 精致低饱和色条与徽章（替代刺眼大面积蓝块）
const SUBJECT_ACCENTS = [
  { bar: '#2563EB', soft: '#EFF6FF', text: '#1D4ED8' },
  { bar: '#0284C7', soft: '#E0F2FE', text: '#0369A1' },
  { bar: '#4F46E5', soft: '#EEF2FF', text: '#4338CA' },
  { bar: '#0D9488', soft: '#F0FDFA', text: '#0F766E' },
  { bar: '#2563EB', soft: '#EFF6FF', text: '#1D4ED8' },
];

function getAccent(seed: number | null | undefined) {
  const idx = Math.abs(Number(seed || 0)) % SUBJECT_ACCENTS.length;
  return SUBJECT_ACCENTS[idx]!;
}

function getSubjectGlyph(subjectName?: string | null, title?: string): string {
  const s = (subjectName || '').trim();
  if (s.includes('数学')) return '数';
  if (s.includes('英语')) return '英';
  if (s.includes('政治')) return '政';
  if (s.includes('教育')) return '教';
  if (s.includes('专业')) return '专';
  if (s) return s.slice(0, 1);
  return (title || '资').replace(/^[【\[（(]+/, '').slice(0, 1) || '资';
}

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
    <!-- Full-Bleed Sticky Glass Header -->
    <header class="sticky top-0 z-30 mp-glass border-b border-[#0B1324]/[0.07]">
      <div class="max-w-[1040px] mx-auto px-4 sm:px-6 pt-3 pb-2.5">
        <!-- Row 1: Brand + Search + Quick Actions -->
        <div class="flex items-center justify-between gap-3">
          <button
            type="button"
            class="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            @click="selectSubject(undefined); clearSearch()"
          >
            <BrandLogo :size="32" class="shadow-xs rounded-xl" />
            <div class="text-left">
              <div class="text-[15px] font-extrabold tracking-tight text-[#0B1324] leading-none">
                猴哥星球
              </div>
              <div class="hidden sm:block text-[11px] text-[#64748B] mt-0.5">
                考研免费资料库
              </div>
            </div>
          </button>

          <form
            class="flex-1 max-w-[460px] bg-[#F1F5FA] hover:bg-[#EBF1F9] focus-within:bg-white focus-within:border-[#2563EB]/40 focus-within:shadow-xs border border-transparent rounded-full px-3.5 h-9 sm:h-10 flex items-center gap-2 transition"
            @submit.prevent="onSearchSubmit"
          >
            <svg class="w-4 h-4 text-[#64748B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              v-model="keyword"
              type="search"
              placeholder="搜索考研资料、名师或真题..."
              class="w-full bg-transparent text-xs sm:text-[13px] font-medium text-[#0B1324] placeholder:text-[#94A3B8] outline-none"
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
              class="h-9 px-2.5 sm:px-3 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer active:scale-95 transition"
              title="客服与反馈"
              aria-label="客服与反馈"
              @click="supportOpen = true"
            >
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
              <span class="hidden sm:inline">客服</span>
            </button>

            <button
              type="button"
              class="w-9 h-9 rounded-full bg-[#F1F5FA] hover:bg-[#E5ECF6] text-[#334155] flex items-center justify-center cursor-pointer active:scale-95 transition"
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

        <!-- Row 2: Prominent Subject Pill Navigation -->
        <nav class="flex items-center gap-2 overflow-x-auto no-scrollbar mt-3 pt-2.5 border-t border-[#0B1324]/[0.055]">
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-full text-[13px] sm:text-[13.5px] font-bold whitespace-nowrap transition cursor-pointer shrink-0"
            :class="
              activeSubjectId === undefined
                ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.28)]'
                : 'bg-[#F1F5FA] text-[#334155] hover:bg-[#E2ECFA] hover:text-[#1D4ED8]'
            "
            @click="selectSubject(undefined)"
          >
            全部
          </button>
          <button
            v-for="sub in subjects"
            :key="sub.id"
            type="button"
            class="px-3.5 py-1.5 rounded-full text-[13px] sm:text-[13.5px] font-bold whitespace-nowrap transition cursor-pointer shrink-0"
            :class="
              activeSubjectId === sub.id
                ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.28)]'
                : 'bg-[#F1F5FA] text-[#334155] hover:bg-[#E2ECFA] hover:text-[#1D4ED8]'
            "
            @click="selectSubject(sub.id)"
          >
            {{ sub.name }}
          </button>
        </nav>
      </div>
    </header>

    <!-- Main Container -->
    <main class="max-w-[1040px] mx-auto px-4 sm:px-6">
      <!-- 后台可配置多条首页公告（2 条及以上自动垂直平滑轮播，悬停暂停，无右侧按钮） -->
      <div
        v-if="notices.length > 0"
        class="pt-3.5"
        @mouseenter="isNoticePaused = true"
        @mouseleave="isNoticePaused = false"
      >
        <div class="w-full px-3.5 py-2.5 rounded-xl bg-white/90 border border-[#0B1324]/[0.06] flex items-center gap-2 text-xs shadow-2xs">
          <span class="mp-pulse-dot shrink-0" />
          <span class="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[11px] font-extrabold shrink-0">公告</span>
          <div class="flex-1 min-w-0 relative h-5 overflow-hidden flex items-center">
            <Transition name="notice-flip">
              <div
                :key="notices[activeNoticeIndex]?.id ?? activeNoticeIndex"
                class="absolute inset-0 flex items-center"
              >
                <span class="font-semibold text-[#334155] truncate">
                  {{ notices[activeNoticeIndex]?.content }}
                </span>
              </div>
            </Transition>
          </div>
          <span
            v-if="notices.length > 1"
            class="text-[11px] text-[#94A3B8] mp-tabular-nums shrink-0"
          >
            {{ activeNoticeIndex + 1 }}/{{ notices.length }}
          </span>
        </div>
      </div>

      <!-- Secondary Category Pills -->
      <div
        v-if="categories.length > 0"
        class="pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          class="px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer border"
          :class="
            activeCategoryId === undefined
              ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
              : 'bg-white border-[#0B1324]/[0.08] text-[#64748B] hover:text-[#0B1324]'
          "
          @click="selectCategory(undefined)"
        >
          全部分类
        </button>
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          class="px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer border"
          :class="
            activeCategoryId === cat.id
              ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
              : 'bg-white border-[#0B1324]/[0.08] text-[#64748B] hover:text-[#0B1324]'
          "
          @click="selectCategory(cat.id)"
        >
          {{ cat.name }}
        </button>
      </div>

      <!-- Top Pinned Horizontal Carousel (轻磨砂高质感卡片 + 桌面翻页按钮，彻底告别廉价大蓝块) -->
      <section v-if="showPinnedCarousel" class="pt-5">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2">
            <span class="w-1 h-4 rounded-full bg-[#2563EB]" />
            <h2 class="text-sm font-extrabold text-[#0B1324] tracking-tight">置顶精选</h2>
            <span class="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold mp-tabular-nums">
              {{ pinnedList.length }}
            </span>
          </div>

          <!-- Desktop Scroll Controls (超过 1 条时才显示) -->
          <div v-if="pinnedList.length > 1" class="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              class="w-7 h-7 rounded-full bg-white border border-[#0B1324]/[0.09] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#2563EB] flex items-center justify-center text-sm cursor-pointer transition"
              aria-label="向左滑动"
              @click="scrollPinned(-1)"
            >
              ‹
            </button>
            <button
              type="button"
              class="w-7 h-7 rounded-full bg-white border border-[#0B1324]/[0.09] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#2563EB] flex items-center justify-center text-sm cursor-pointer transition"
              aria-label="向右滑动"
              @click="scrollPinned(1)"
            >
              ›
            </button>
          </div>
          <span v-if="pinnedList.length > 1" class="sm:hidden text-xs text-[#94A3B8]">左右滑动</span>
        </div>

        <div
          ref="pinnedScrollRef"
          class="flex gap-3 overflow-x-auto no-scrollbar pb-1.5 snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-0 -mx-4 px-4 sm:mx-0 sm:px-0"
          @scroll.passive="updateActivePinnedIndex"
          @mouseenter="pausePinnedAutoScroll"
          @mouseleave="pausePinnedTemporarily(1800)"
          @touchstart.passive="pausePinnedAutoScroll"
          @touchend.passive="pausePinnedTemporarily(4500)"
        >
          <article
            v-for="item in pinnedList"
            :key="item.id"
            class="mp-pinned-card w-[252px] sm:w-[272px] shrink-0 snap-start rounded-2xl p-4 cursor-pointer flex flex-col justify-between relative overflow-hidden group"
            @click="goDetail(item.id)"
          >
            <!-- Subtle top hairline accent -->
            <span
              class="absolute left-0 right-0 top-0 h-[3px]"
              :style="{ background: getAccent(item.subjectId).bar }"
            />

            <div>
              <div class="flex items-center justify-between gap-2 mb-2.5">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold"
                  :style="{
                    background: getAccent(item.subjectId).soft,
                    color: getAccent(item.subjectId).text,
                  }"
                >
                  <span>置顶</span>
                  <span v-if="item.subjectName" class="opacity-45">·</span>
                  <span v-if="item.subjectName">{{ item.subjectName }}</span>
                </span>

                <div class="flex items-center gap-1 shrink-0">
                  <span
                    v-if="item.hasBaidu"
                    class="px-1.5 h-5 rounded-md border border-[#0B1324]/[0.09] bg-white/90 text-[#64748B] group-hover:border-[#2563EB]/30 group-hover:text-[#2563EB] inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    title="支持百度网盘"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-[#2563EB]/75" />
                    <span>度</span>
                  </span>
                  <span
                    v-if="item.hasQuark"
                    class="px-1.5 h-5 rounded-md border border-[#0B1324]/[0.09] bg-white/90 text-[#64748B] group-hover:border-[#4F46E5]/30 group-hover:text-[#4F46E5] inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    title="支持夸克网盘"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-[#4F46E5]/75" />
                    <span>夸</span>
                  </span>
                </div>
              </div>

              <h3 class="text-[14px] font-extrabold text-[#0B1324] group-hover:text-[#2563EB] leading-snug line-clamp-2 transition-colors">
                {{ item.title }}
              </h3>
            </div>

            <div class="flex items-center justify-between mt-3.5 pt-2.5 border-t border-[#2563EB]/[0.08] text-xs">
              <span class="text-[#64748B] truncate">
                {{ item.categoryName || '持续更新中' }}
              </span>
              <span class="font-bold text-[#2563EB] shrink-0 group-hover:translate-x-0.5 transition-transform">
                领取 ›
              </span>
            </div>
          </article>
        </div>

        <!-- Pinned Pagination Indicator Dots -->
        <div
          v-if="pinnedList.length > 1"
          class="flex items-center justify-center gap-1.5 pt-2"
        >
          <button
            v-for="(item, idx) in pinnedList"
            :key="item.id"
            type="button"
            class="h-1.5 rounded-full transition-all duration-300 cursor-pointer"
            :class="
              activePinnedIndex === idx
                ? 'w-5 bg-[#2563EB]'
                : 'w-1.5 bg-[#CBD5E1] hover:bg-[#94A3B8]'
            "
            :aria-label="`切换到第 ${idx + 1} 条置顶资料`"
            @click="scrollPinnedTo(idx)"
          />
        </div>
      </section>

      <!-- Main Resource Feed (手机 1 列 / 电脑 2 列精致网格，彻底消除右边空洞！) -->
      <section class="pt-6">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-extrabold text-[#0B1324] tracking-tight">
              {{ submittedKeyword ? `“${submittedKeyword}”的搜索结果` : '全部资源' }}
            </h2>
            <span class="text-xs text-[#94A3B8] mp-tabular-nums">共 {{ total }} 份</span>
          </div>
          <button
            v-if="submittedKeyword || activeSubjectId || activeCategoryId"
            type="button"
            class="text-xs font-bold text-[#2563EB] cursor-pointer hover:underline"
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
            class="mp-card rounded-2xl p-4 animate-pulse flex items-center gap-3.5"
          >
            <div class="w-11 h-11 rounded-xl bg-[#EBF1FA] shrink-0" />
            <div class="flex-1 space-y-2">
              <div class="h-4 bg-[#EBF1FA] rounded-md w-4/5" />
              <div class="h-3 bg-[#EBF1FA] rounded-md w-2/5" />
            </div>
          </div>
        </div>

        <!-- Empty State -->
        <div
          v-else-if="list.length === 0 && !showPinnedCarousel"
          class="mp-card rounded-2xl py-16 px-6 text-center"
        >
          <div class="text-sm font-bold text-[#0B1324]">暂无相关资料</div>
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

        <!-- Responsive 1-col Mobile / 2-col Desktop Feed -->
        <template v-else>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <article
              v-for="item in list"
              :key="item.id"
              class="mp-card mp-card-hover rounded-2xl p-3.5 sm:p-4 cursor-pointer flex items-center gap-3.5 group"
              @click="goDetail(item.id)"
            >
              <!-- Cover Thumbnail or Crisp Monogram Tile -->
              <img
                v-if="item.coverImage"
                :src="resolveAssetUrl(item.coverImage)"
                alt=""
                loading="lazy"
                class="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#0B1324]/[0.06]"
              />
              <div
                v-else
                class="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[15px] font-extrabold border"
                :style="{
                  background: getAccent(item.subjectId).soft,
                  color: getAccent(item.subjectId).text,
                  borderColor: 'rgba(37, 99, 235, 0.1)',
                }"
              >
                {{ getSubjectGlyph(item.subjectName, item.title) }}
              </div>

              <!-- Title + Meta -->
              <div class="flex-1 min-w-0">
                <h3 class="text-[14px] font-bold text-[#0B1324] group-hover:text-[#2563EB] leading-snug line-clamp-2 transition-colors">
                  <span
                    v-if="item.isTop === 1"
                    class="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[11px] font-extrabold align-middle"
                  >
                    置顶
                  </span>
                  {{ item.title }}
                </h3>

                <div class="flex flex-nowrap items-center gap-1.5 mt-2 overflow-hidden">
                  <span
                    v-if="item.subjectName"
                    class="px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 whitespace-nowrap"
                    :style="{
                      background: getAccent(item.subjectId).soft,
                      color: getAccent(item.subjectId).text,
                    }"
                  >
                    {{ item.subjectName }}
                  </span>
                  <span
                    v-if="item.categoryName"
                    class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F1F5F9] text-[#334155] min-w-0 truncate"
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

              <!-- Right Subtle Pan Chips (降权为克制轻描边，不抢科目/分类标签风头) -->
              <div class="flex items-center gap-1 shrink-0 self-center">
                <span
                  v-if="item.hasBaidu"
                  class="px-1.5 h-5 rounded-md border border-[#0B1324]/[0.09] bg-[#FAFBFD] text-[#64748B] group-hover:border-[#2563EB]/30 group-hover:text-[#2563EB] inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                  title="支持百度网盘"
                >
                  <span class="w-1.5 h-1.5 rounded-full bg-[#2563EB]/75" />
                  <span>度</span>
                </span>
                <span
                  v-if="item.hasQuark"
                  class="px-1.5 h-5 rounded-md border border-[#0B1324]/[0.09] bg-[#FAFBFD] text-[#64748B] group-hover:border-[#4F46E5]/30 group-hover:text-[#4F46E5] inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                  title="支持夸克网盘"
                >
                  <span class="w-1.5 h-1.5 rounded-full bg-[#4F46E5]/75" />
                  <span>夸</span>
                </span>
                <span class="hidden sm:inline-block text-[#CBD5E1] group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition ml-0.5 text-base leading-none">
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
