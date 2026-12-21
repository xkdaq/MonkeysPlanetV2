<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { clearAuthSession, getStoredUser } from '../api/client';
import {
  pendingFeedbackCount,
  refreshPendingFeedbackCount,
} from '../composables/useAdminBadge';
import BrandLogo from './BrandLogo.vue';

const route = useRoute();
const router = useRouter();
const mobileMenuOpen = ref(false);
const opsExpanded = ref(true);
const user = computed(() => getStoredUser() || { username: 'admin', nickname: '管理员' });

const primaryNavItems = [
  { to: '/dashboard', label: '数据看板', key: 'dashboard' },
  { to: '/materials', label: '资料管理', key: 'materials' },
  { to: '/taxonomy', label: '科目与分类', key: 'taxonomy' },
];

const opsChildren = [
  { to: '/operations/notices', label: '公告管理', key: 'notices' },
  { to: '/operations/feedbacks', label: '反馈管理', key: 'feedbacks' },
  { to: '/operations/settings', label: '系统设置', key: 'settings' },
];

const isOpsActive = computed(() => route.path.startsWith('/operations'));

watch(isOpsActive, (val) => {
  if (val) opsExpanded.value = true;
});

watch(
  () => route.fullPath,
  () => {
    void refreshPendingFeedbackCount();
  },
);

onMounted(() => {
  void refreshPendingFeedbackCount();
});

function logout() {
  clearAuthSession();
  router.replace('/login');
}
</script>

<template>
  <div class="min-h-screen flex flex-col lg:flex-row bg-[#F5F8FC]">
    <!-- Desktop Sidebar -->
    <aside class="hidden lg:flex lg:w-[232px] shrink-0 bg-white border-r border-[#0B1324]/[0.075] flex-col justify-between p-4 sticky top-0 h-screen">
      <div class="overflow-y-auto">
        <div class="flex items-center gap-2.5 px-2 py-2 mb-6">
          <BrandLogo :size="36" />
          <div>
            <div class="text-sm font-extrabold tracking-tight text-[#0B1324]">猴哥星球</div>
            <div class="text-xs text-[#64748B]">Admin Console V2</div>
          </div>
        </div>

        <nav class="space-y-1">
          <router-link
            v-for="item in primaryNavItems"
            :key="item.key"
            :to="item.to"
            class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition"
            :class="
              route.path.startsWith(item.to)
                ? 'bg-[#EFF6FF] text-[#2563EB]'
                : 'text-[#475569] hover:bg-[#F8FAFD] hover:text-[#0B1324]'
            "
          >
            <svg v-if="item.key === 'dashboard'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 3v18h18" /><path d="M7 14l4-4 3 3 5-6" />
            </svg>
            <svg v-else-if="item.key === 'materials'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            <svg v-else class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
            <span>{{ item.label }}</span>
          </router-link>

          <!-- 一级目录：运营管理（含左侧二级菜单） -->
          <div class="pt-1">
            <button
              type="button"
              class="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer"
              :class="
                isOpsActive
                  ? 'text-[#0B1324] bg-[#F8FAFD]'
                  : 'text-[#475569] hover:bg-[#F8FAFD] hover:text-[#0B1324]'
              "
              @click="opsExpanded = !opsExpanded"
            >
              <span class="flex items-center gap-2.5">
                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <span>运营管理</span>
              </span>
              <svg
                class="w-3.5 h-3.5 text-[#94A3B8] transition-transform duration-200"
                :class="opsExpanded ? 'rotate-180' : ''"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <div
              v-show="opsExpanded"
              class="mt-1 ml-5 pl-3 border-l border-[#0B1324]/[0.08] space-y-1"
            >
              <router-link
                v-for="sub in opsChildren"
                :key="sub.key"
                :to="sub.to"
                class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition"
                :class="
                  route.path === sub.to
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'text-[#64748B] hover:bg-[#F8FAFD] hover:text-[#0B1324]'
                "
              >
                <span>{{ sub.label }}</span>
                <span
                  v-if="sub.key === 'feedbacks' && pendingFeedbackCount > 0"
                  class="px-1.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-[11px] font-extrabold tabular leading-none"
                >
                  {{ pendingFeedbackCount }}
                </span>
              </router-link>
            </div>
          </div>
        </nav>
      </div>

      <div class="pt-4 border-t border-[#0B1324]/[0.075] flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center text-xs font-extrabold shrink-0">
            {{ (user.nickname || user.username).slice(0, 1).toUpperCase() }}
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-[#0B1324] truncate">{{ user.nickname || user.username }}</div>
            <div class="text-xs text-[#94A3B8] truncate">@{{ user.username }}</div>
          </div>
        </div>
        <button
          type="button"
          class="px-2 py-1 rounded-lg text-xs font-semibold text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition cursor-pointer"
          @click="logout"
        >
          退出
        </button>
      </div>
    </aside>

    <!-- Mobile Header -->
    <header class="lg:hidden sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#0B1324]/[0.075] px-4 h-14 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <BrandLogo :size="30" />
        <span class="text-sm font-extrabold text-[#0B1324]">猴哥星球后台</span>
      </div>
      <button
        type="button"
        class="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] text-xs font-bold cursor-pointer"
        @click="mobileMenuOpen = !mobileMenuOpen"
      >
        {{ mobileMenuOpen ? '收起' : '菜单' }}
      </button>
    </header>

    <div
      v-if="mobileMenuOpen"
      class="lg:hidden bg-white border-b border-[#0B1324]/[0.075] px-4 py-3 space-y-2"
    >
      <div class="flex flex-wrap gap-2">
        <router-link
          v-for="item in primaryNavItems"
          :key="item.key"
          :to="item.to"
          class="px-3 py-1.5 rounded-lg text-xs font-bold"
          :class="route.path.startsWith(item.to) ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F5F8FC] text-[#475569]'"
          @click="mobileMenuOpen = false"
        >
          {{ item.label }}
        </router-link>
      </div>
      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-[#0B1324]/[0.06]">
        <span class="text-xs font-bold text-[#94A3B8]">运营管理：</span>
        <router-link
          v-for="sub in opsChildren"
          :key="sub.key"
          :to="sub.to"
          class="px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
          :class="route.path === sub.to ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F5F8FC] text-[#475569]'"
          @click="mobileMenuOpen = false"
        >
          <span>{{ sub.label }}</span>
          <span
            v-if="sub.key === 'feedbacks' && pendingFeedbackCount > 0"
            class="px-1.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-[10px] font-extrabold tabular leading-none"
          >
            {{ pendingFeedbackCount }}
          </span>
        </router-link>
        <button
          type="button"
          class="px-3 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] text-xs font-bold ml-auto"
          @click="logout"
        >
          退出
        </button>
      </div>
    </div>

    <!-- Page Main -->
    <main class="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
      <router-view />
    </main>
  </div>
</template>
