<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import type { StatsOverviewDTO } from '@mp/shared';
import { apiRequest, buildQuery } from '../api/client';
import { showToast } from '../composables/useToast';

type ClientFilter = 'all' | 'h5' | 'mini';
type RangePreset = 'today' | '7d' | '30d' | 'custom';

const loading = ref(false);
const clientType = ref<ClientFilter>('all');
const preset = ref<RangePreset>('7d');
const startDate = ref('');
const endDate = ref('');
const stats = ref<StatsOverviewDTO | null>(null);

const trendEl = ref<HTMLDivElement | null>(null);
const hourlyEl = ref<HTMLDivElement | null>(null);
let trendChart: echarts.ECharts | null = null;
let hourlyChart: echarts.ECharts | null = null;

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function applyPreset(next: RangePreset) {
  preset.value = next;
  if (next === 'custom') return;
  const now = new Date();
  const end = formatLocalYmd(now);
  const days = next === 'today' ? 0 : next === '7d' ? 6 : 29;
  const startObj = new Date(now.getTime() - days * 86_400_000);
  startDate.value = formatLocalYmd(startObj);
  endDate.value = end;
  fetchStats();
}

async function fetchStats() {
  loading.value = true;
  try {
    const q = buildQuery({
      startDate: startDate.value,
      endDate: endDate.value,
      clientType: clientType.value,
    });
    stats.value = await apiRequest<StatsOverviewDTO>(`/api/admin/stats/overview${q}`);
    await nextTick();
    renderCharts();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '加载统计数据失败', 'error');
  } finally {
    loading.value = false;
  }
}

const channelShare = computed(() => {
  const rows = stats.value?.clientBreakdown || [];
  const h5 = rows.find((r) => r.clientType === 'h5')?.pv ?? 0;
  const mini = rows.find((r) => r.clientType === 'mini')?.pv ?? 0;
  const total = h5 + mini;
  return {
    h5,
    mini,
    h5Pct: total > 0 ? Math.round((h5 / total) * 100) : 0,
    miniPct: total > 0 ? Math.round((mini / total) * 100) : 0,
  };
});

const panShare = computed(() => {
  const baidu = stats.value?.kpi.baiduClick.value ?? 0;
  const quark = stats.value?.kpi.quarkClick.value ?? 0;
  const total = baidu + quark;
  return {
    baidu,
    quark,
    baiduPct: total > 0 ? Math.round((baidu / total) * 100) : 0,
    quarkPct: total > 0 ? Math.round((quark / total) * 100) : 0,
  };
});

function formatChange(rate: number | null): string {
  if (rate === null) return '—';
  return `${rate >= 0 ? '+' : ''}${rate}%`;
}

function renderCharts() {
  if (!stats.value) return;

  if (trendEl.value) {
    if (!trendChart) trendChart = echarts.init(trendEl.value);
    const dates = stats.value.trend.map((t) => t.date.slice(5));
    trendChart.setOption({
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0B1324',
        borderWidth: 0,
        textStyle: { color: '#FFFFFF', fontSize: 12 },
      },
      legend: {
        right: 0,
        top: 0,
        textStyle: { color: '#64748B', fontSize: 12 },
      },
      grid: { left: 42, right: 16, top: 36, bottom: 26 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: 'rgba(11,19,36,0.08)' } },
        axisLabel: { color: '#64748B', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: 'rgba(11,19,36,0.06)', type: 'dashed' } },
        axisLabel: { color: '#94A3B8', fontSize: 12 },
      },
      series: [
        {
          name: 'PV 浏览',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          data: stats.value.trend.map((t) => t.pv),
          itemStyle: { color: '#2563EB' },
          lineStyle: { width: 2.6, color: '#2563EB' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(37, 99, 235, 0.22)' },
              { offset: 1, color: 'rgba(37, 99, 235, 0.01)' },
            ]),
          },
        },
        {
          name: '网盘点击',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          data: stats.value.trend.map((t) => t.panClick),
          itemStyle: { color: '#0EA5E9' },
          lineStyle: { width: 2, type: 'dashed', color: '#0EA5E9' },
        },
      ],
    });
  }

  if (hourlyEl.value) {
    if (!hourlyChart) hourlyChart = echarts.init(hourlyEl.value);
    const values = stats.value.hourly.map((h) => h.pv);
    const peak = Math.max(...values, 0);
    hourlyChart.setOption({
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0B1324',
        borderWidth: 0,
        textStyle: { color: '#FFFFFF', fontSize: 12 },
      },
      grid: { left: 32, right: 10, top: 18, bottom: 26 },
      xAxis: {
        type: 'category',
        data: stats.value.hourly.map((h) => h.hour.slice(0, 2) + 'h'),
        axisLine: { lineStyle: { color: 'rgba(11,19,36,0.08)' } },
        axisLabel: { color: '#94A3B8', fontSize: 11, interval: 3 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: 'rgba(11,19,36,0.06)', type: 'dashed' } },
        axisLabel: { color: '#94A3B8', fontSize: 11 },
      },
      series: [
        {
          name: 'PV',
          type: 'bar',
          barMaxWidth: 14,
          data: values.map((v) => ({
            value: v,
            itemStyle: {
              borderRadius: [4, 4, 0, 0],
              color: v === peak && peak > 0 ? '#2563EB' : 'rgba(37, 99, 235, 0.25)',
            },
          })),
        },
      ],
    });
  }
}

function handleResize() {
  trendChart?.resize();
  hourlyChart?.resize();
}

watch(clientType, () => fetchStats());

onMounted(() => {
  applyPreset('7d');
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  trendChart?.dispose();
  hourlyChart?.dispose();
});
</script>

<template>
  <div class="space-y-5">
    <!-- Top Header & Filters -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">数据统计看板</h1>
        <p class="text-xs text-[#64748B] mt-0.5">聚焦资料浏览、网盘点击与转化漏斗，实时掌握各端流量</p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="bg-[#EBF1FA] p-1 rounded-xl flex items-center gap-1 text-xs font-bold">
          <button
            v-for="item in [
              { k: 'all', label: '全端汇总' },
              { k: 'h5', label: '微信 H5' },
              { k: 'mini', label: '小程序' },
            ]"
            :key="item.k"
            type="button"
            class="px-3 py-1.5 rounded-lg transition cursor-pointer"
            :class="clientType === item.k ? 'bg-white text-[#0B1324] shadow-xs' : 'text-[#64748B]'"
            @click="clientType = item.k as ClientFilter"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="bg-[#EBF1FA] p-1 rounded-xl flex items-center gap-1 text-xs font-bold">
          <button
            v-for="r in [
              { k: 'today', label: '今日' },
              { k: '7d', label: '近 7 天' },
              { k: '30d', label: '近 30 天' },
            ]"
            :key="r.k"
            type="button"
            class="px-3 py-1.5 rounded-lg transition cursor-pointer"
            :class="preset === r.k ? 'bg-white text-[#0B1324] shadow-xs' : 'text-[#64748B]'"
            @click="applyPreset(r.k as RangePreset)"
          >
            {{ r.label }}
          </button>
        </div>

        <div class="flex items-center gap-1.5 bg-white border border-[#0B1324]/[0.08] rounded-xl px-2.5 py-1 text-xs">
          <input
            v-model="startDate"
            type="date"
            class="bg-transparent outline-none text-[#334155]"
            @change="preset = 'custom'; fetchStats()"
          />
          <span class="text-[#94A3B8]">至</span>
          <input
            v-model="endDate"
            type="date"
            class="bg-transparent outline-none text-[#334155]"
            @change="preset = 'custom'; fetchStats()"
          />
        </div>
      </div>
    </div>

    <!-- Bento KPI Cards -->
    <div class="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
      <div
        v-for="card in [
          {
            label: '总浏览量 (PV)',
            val: stats?.kpi.pv.value ?? 0,
            change: stats?.kpi.pv.changeRate ?? null,
            sub: '较上一周期对比',
          },
          {
            label: '独立访客 (UV)',
            val: stats?.kpi.uv.value ?? 0,
            change: stats?.kpi.uv.changeRate ?? null,
            sub: '去重 IP 访问数',
          },
          {
            label: '资料详情查看',
            val: stats?.kpi.detailView.value ?? 0,
            change: stats?.kpi.detailView.changeRate ?? null,
            sub: '有效内容触达次数',
          },
          {
            label: '网盘领取点击',
            val: stats?.kpi.panClick.value ?? 0,
            change: stats?.kpi.panClick.changeRate ?? null,
            sub: `详情 → 网盘转化率 ${stats?.kpi.conversionRate ?? 0}%`,
            accent: true,
          },
        ]"
        :key="card.label"
        class="mp-card rounded-2xl p-5 flex flex-col justify-between gap-2"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[#64748B]">{{ card.label }}</span>
          <span
            class="px-2 py-0.5 rounded-full text-xs font-bold tabular"
            :class="
              card.change !== null && card.change < 0
                ? 'bg-[#FEF2F2] text-[#DC2626]'
                : card.accent
                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                  : 'bg-[#EFF6FF] text-[#2563EB]'
            "
          >
            {{ formatChange(card.change) }}
          </span>
        </div>
        <div class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1324] tabular">
          {{ loading && !stats ? '...' : card.val.toLocaleString() }}
        </div>
        <div class="text-xs text-[#64748B]">{{ card.sub }}</div>
      </div>
    </div>

    <!-- Trend + Channel Breakdown -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-4">
      <div class="mp-card rounded-2xl p-5 xl:col-span-2">
        <div class="mb-2">
          <h2 class="text-sm font-extrabold text-[#0B1324]">访问与网盘点击趋势</h2>
          <p class="text-xs text-[#64748B] mt-0.5">{{ startDate }} ~ {{ endDate }}</p>
        </div>
        <div ref="trendEl" class="w-full h-[250px]" />
      </div>

      <div class="mp-card rounded-2xl p-5 flex flex-col justify-between gap-5">
        <div>
          <h2 class="text-sm font-extrabold text-[#0B1324]">渠道与网盘偏好</h2>
          <p class="text-xs text-[#64748B] mt-0.5">微信 H5 与小程序流量占比</p>
        </div>

        <div class="space-y-3">
          <div>
            <div class="flex items-center justify-between text-xs mb-1.5">
              <span class="font-semibold text-[#334155]">微信 H5 端</span>
              <span class="font-bold text-[#0B1324] tabular">{{ channelShare.h5Pct }}% ({{ channelShare.h5.toLocaleString() }})</span>
            </div>
            <div class="h-2.5 rounded-full bg-[#EBF1FA] overflow-hidden">
              <div class="h-full rounded-full bg-[#2563EB] transition-all" :style="{ width: `${channelShare.h5Pct}%` }" />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1.5">
              <span class="font-semibold text-[#334155]">微信小程序端</span>
              <span class="font-bold text-[#0B1324] tabular">{{ channelShare.miniPct }}% ({{ channelShare.mini.toLocaleString() }})</span>
            </div>
            <div class="h-2.5 rounded-full bg-[#EBF1FA] overflow-hidden">
              <div class="h-full rounded-full bg-[#0EA5E9] transition-all" :style="{ width: `${channelShare.miniPct}%` }" />
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#0B1324]/[0.07]">
          <div class="rounded-xl p-3.5 bg-[#EFF6FF] text-[#2563EB]">
            <div class="text-xs opacity-80 font-semibold">百度网盘点击</div>
            <div class="text-lg font-extrabold tabular mt-0.5">{{ panShare.baiduPct }}%</div>
            <div class="text-xs opacity-75 tabular">{{ panShare.baidu.toLocaleString() }} 次</div>
          </div>
          <div class="rounded-xl p-3.5 bg-[#EEF2FF] text-[#4F46E5]">
            <div class="text-xs opacity-80 font-semibold">夸克网盘点击</div>
            <div class="text-lg font-extrabold tabular mt-0.5">{{ panShare.quarkPct }}%</div>
            <div class="text-xs opacity-75 tabular">{{ panShare.quark.toLocaleString() }} 次</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Hourly + Top Materials -->
    <div class="grid grid-cols-1 xl:grid-cols-5 gap-4">
      <div class="mp-card rounded-2xl p-5 xl:col-span-2">
        <div class="flex items-center justify-between mb-2">
          <div>
            <h2 class="text-sm font-extrabold text-[#0B1324]">24 小时分时分布</h2>
            <p class="text-xs text-[#64748B] mt-0.5">统计日期：{{ endDate }}</p>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EFF6FF] text-[#2563EB]">高峰高亮</span>
        </div>
        <div ref="hourlyEl" class="w-full h-[220px]" />
      </div>

      <div class="mp-card rounded-2xl p-5 xl:col-span-3">
        <div class="flex items-center justify-between mb-3">
          <div>
            <h2 class="text-sm font-extrabold text-[#0B1324]">热门资料转化排行 Top 20</h2>
            <p class="text-xs text-[#64748B] mt-0.5">浏览高但点击偏低时，可排查网盘链接是否失效</p>
          </div>
          <router-link to="/materials" class="text-xs font-bold text-[#2563EB] hover:underline">
            去管理资料 →
          </router-link>
        </div>

        <div v-if="!stats?.topMaterials.length" class="py-12 text-center text-xs text-[#94A3B8]">
          该时间段暂无资料访问数据
        </div>

        <div v-else class="max-h-[260px] overflow-y-auto divide-y divide-[#0B1324]/[0.06]">
          <div
            v-for="(item, idx) in stats.topMaterials"
            :key="item.materialId"
            class="py-2.5 flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span
                class="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 tabular"
                :class="idx < 3 ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F1F5F9] text-[#64748B]'"
              >
                {{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <div class="text-xs font-bold text-[#0B1324] truncate">{{ item.materialTitle }}</div>
                <div class="text-xs text-[#94A3B8] tabular">
                  百度 {{ item.baiduClick }} · 夸克 {{ item.quarkClick }}
                </div>
              </div>
            </div>
            <div class="flex items-center gap-3 shrink-0 tabular text-xs">
              <div class="text-right">
                <div class="font-extrabold text-[#0B1324]">{{ item.panClick }} 领</div>
                <div class="text-[#94A3B8]">{{ item.detailView }} 看</div>
              </div>
              <span class="px-2 py-0.5 rounded-full font-bold bg-[#EFF6FF] text-[#2563EB] min-w-[52px] text-center">
                {{ item.conversionRate }}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
