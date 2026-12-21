<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import type {
  FeedbackItemDTO,
  NoticeItemDTO,
  PaginatedResult,
  SupportConfigDTO,
} from '@mp/shared';
import { apiRequest, buildQuery, resolveAssetUrl } from '../api/client';
import { setPendingFeedbackCount } from '../composables/useAdminBadge';
import { showToast } from '../composables/useToast';

type OpsTab = 'notices' | 'feedbacks' | 'settings';

const route = useRoute();

const activeTab = computed<OpsTab>(() => {
  const metaTab = route.meta.opsTab;
  if (metaTab === 'feedbacks' || metaTab === 'settings') return metaTab;
  if (route.path.endsWith('/feedbacks')) return 'feedbacks';
  if (route.path.endsWith('/settings')) return 'settings';
  return 'notices';
});

const pageHeader = computed(() => {
  if (activeTab.value === 'feedbacks') {
    return {
      title: '反馈管理',
      desc: '查看并处理来自 Web/H5 与小程序的链接失效、求资料及问题反馈',
    };
  }
  if (activeTab.value === 'settings') {
    return {
      title: '系统设置',
      desc: '配置 Web 端客服二维码与联系方式，以及修改管理员密码',
    };
  }
  return {
    title: '公告管理',
    desc: '配置多条首页公告与展示排序，2 条及以上时前端自动平滑轮播',
  };
});

// =====================================================================
// Tab 1: 公告管理
// =====================================================================
const notices = ref<NoticeItemDTO[]>([]);
const loadingNotices = ref(false);
const savingNotice = ref(false);
const editingNoticeId = ref<number | null>(null);

const noticeForm = reactive({
  content: '',
  sort: 10,
  status: 1,
});

const activeNotices = computed(() => notices.value.filter((n) => n.status === 1));
const previewIdx = ref(0);
const currentPreviewNotice = computed(() => {
  const arr = activeNotices.value;
  if (!arr.length) return null;
  return arr[previewIdx.value % arr.length] || arr[0];
});
let previewTimer: ReturnType<typeof setInterval> | null = null;

function restartPreviewTimer() {
  if (previewTimer) clearInterval(previewTimer);
  previewIdx.value = 0;
  if (activeNotices.value.length <= 1) return;
  previewTimer = setInterval(() => {
    previewIdx.value = (previewIdx.value + 1) % activeNotices.value.length;
  }, 3000);
}

watch(activeNotices, () => restartPreviewTimer());

async function fetchNotices() {
  loadingNotices.value = true;
  try {
    notices.value = await apiRequest<NoticeItemDTO[]>('/api/admin/notices');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '加载公告失败', 'error');
  } finally {
    loadingNotices.value = false;
  }
}

function resetNoticeForm() {
  editingNoticeId.value = null;
  noticeForm.content = '';
  noticeForm.sort = 10;
  noticeForm.status = 1;
}

function startEditNotice(item: NoticeItemDTO) {
  editingNoticeId.value = item.id;
  noticeForm.content = item.content;
  noticeForm.sort = item.sort;
  noticeForm.status = item.status;
}

async function submitNotice() {
  if (!noticeForm.content.trim()) return showToast('请输入公告文案', 'error');
  savingNotice.value = true;
  try {
    const payload = {
      content: noticeForm.content.trim(),
      sort: Number(noticeForm.sort) || 0,
      status: noticeForm.status,
    };
    if (editingNoticeId.value) {
      await apiRequest(`/api/admin/notices/${editingNoticeId.value}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('公告已更新', 'success');
    } else {
      await apiRequest('/api/admin/notices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('公告已新增', 'success');
    }
    resetNoticeForm();
    await fetchNotices();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    savingNotice.value = false;
  }
}

async function toggleNoticeStatus(item: NoticeItemDTO) {
  const nextStatus = item.status === 1 ? 0 : 1;
  try {
    await apiRequest(`/api/admin/notices/${item.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    item.status = nextStatus;
    showToast(nextStatus === 1 ? '已启用展示' : '已停用隐藏', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

async function updateNoticeSort(item: NoticeItemDTO, delta: number) {
  try {
    await apiRequest(`/api/admin/notices/${item.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ sort: (Number(item.sort) || 0) + delta }),
    });
    await fetchNotices();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '排序更新失败', 'error');
  }
}

async function deleteNotice(item: NoticeItemDTO) {
  if (!window.confirm(`确定删除公告「${item.content}」吗？`)) return;
  try {
    await apiRequest(`/api/admin/notices/${item.id}`, { method: 'DELETE' });
    showToast('公告已删除', 'success');
    if (editingNoticeId.value === item.id) resetNoticeForm();
    await fetchNotices();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '删除失败', 'error');
  }
}

// =====================================================================
// Tab 2: 反馈管理（直连原有 sys_feedback 表）
// =====================================================================
const FEEDBACK_TYPE_MAP: Record<number, { label: string; cls: string }> = {
  6: { label: '链接失效', cls: 'bg-[#FEF2F2] text-[#DC2626]' },
  5: { label: '求资料', cls: 'bg-[#EFF6FF] text-[#2563EB]' },
  2: { label: '内容/BUG', cls: 'bg-[#FFFBEB] text-[#D97706]' },
  1: { label: '功能建议', cls: 'bg-[#EEF2FF] text-[#4F46E5]' },
  3: { label: '账号问题', cls: 'bg-[#F1F5F9] text-[#475569]' },
  4: { label: '其他', cls: 'bg-[#F1F5F9] text-[#64748B]' },
};

const FEEDBACK_STATUS_MAP: Record<number, { label: string; cls: string }> = {
  0: { label: '待处理', cls: 'bg-[#FFFBEB] text-[#D97706]' },
  1: { label: '处理中', cls: 'bg-[#EFF6FF] text-[#2563EB]' },
  2: { label: '已解决', cls: 'bg-[#ECFDF5] text-[#059669]' },
  3: { label: '已忽略', cls: 'bg-[#F1F5F9] text-[#64748B]' },
};

const feedbacks = ref<FeedbackItemDTO[]>([]);
const feedbackTotal = ref(0);
const pendingFeedbackCount = ref(0);
const feedbackPage = ref(1);
const feedbackPageSize = 15;
const loadingFeedbacks = ref(false);

const fbFilter = reactive({
  status: '' as string | number,
  feedbackType: '' as string | number,
  keyword: '',
});

const handlingItem = ref<FeedbackItemDTO | null>(null);
const handleForm = reactive({ status: 2, handleRemark: '' });
const savingHandle = ref(false);

const feedbackTotalPages = computed(() =>
  Math.max(1, Math.ceil(feedbackTotal.value / feedbackPageSize)),
);

async function fetchFeedbacks(resetPage = false) {
  if (resetPage) feedbackPage.value = 1;
  loadingFeedbacks.value = true;
  try {
    const q = buildQuery({
      status: fbFilter.status === '' ? undefined : fbFilter.status,
      feedbackType: fbFilter.feedbackType === '' ? undefined : fbFilter.feedbackType,
      keyword: fbFilter.keyword.trim() || undefined,
      page: feedbackPage.value,
      pageSize: feedbackPageSize,
    });
    const res = await apiRequest<PaginatedResult<FeedbackItemDTO> & { pendingCount?: number }>(
      `/api/admin/feedbacks${q}`,
    );
    feedbacks.value = res.list;
    feedbackTotal.value = res.total;
    if (res.pendingCount !== undefined) {
      pendingFeedbackCount.value = res.pendingCount;
      setPendingFeedbackCount(res.pendingCount);
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : '加载反馈失败', 'error');
  } finally {
    loadingFeedbacks.value = false;
  }
}

function openHandleModal(item: FeedbackItemDTO) {
  handlingItem.value = item;
  handleForm.status = item.status === 0 ? 2 : item.status;
  handleForm.handleRemark = item.handleRemark || '';
}

async function submitHandle() {
  if (!handlingItem.value) return;
  savingHandle.value = true;
  try {
    await apiRequest(`/api/admin/feedbacks/${handlingItem.value.id}/handle`, {
      method: 'PUT',
      body: JSON.stringify({
        status: handleForm.status,
        handleRemark: handleForm.handleRemark.trim() || null,
      }),
    });
    showToast('处理结果已保存', 'success');
    handlingItem.value = null;
    await fetchFeedbacks();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    savingHandle.value = false;
  }
}

async function deleteFeedback(item: FeedbackItemDTO) {
  if (!window.confirm(`确定删除反馈 #${item.id} 吗？`)) return;
  try {
    await apiRequest(`/api/admin/feedbacks/${item.id}`, { method: 'DELETE' });
    showToast('已删除反馈', 'success');
    await fetchFeedbacks();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '删除失败', 'error');
  }
}

function parseImages(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x) : [];
  } catch {
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// =====================================================================
// Tab 3: 系统设置（客服配置 + 修改密码）
// =====================================================================
const supportForm = reactive<SupportConfigDTO>({
  wechatId: '',
  qrcodeUrl: '',
  officialAccount: '猴子考研',
  email: 'monkeys.xu@qq.com',
  tip: '',
});
const savingSupport = ref(false);
const uploadingQr = ref(false);

async function fetchSupport() {
  try {
    const data = await apiRequest<SupportConfigDTO>('/api/admin/support');
    Object.assign(supportForm, data);
  } catch {
    // 静默兜底
  }
}

async function handleQrUpload(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploadingQr.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiRequest<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: fd,
    });
    supportForm.qrcodeUrl = res.url;
    showToast('客服二维码已上传', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '上传失败', 'error');
  } finally {
    uploadingQr.value = false;
    input.value = '';
  }
}

async function saveSupport() {
  savingSupport.value = true;
  try {
    await apiRequest('/api/admin/support', {
      method: 'PUT',
      body: JSON.stringify(supportForm),
    });
    showToast('客服配置已保存并立即生效', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    savingSupport.value = false;
  }
}

const savingPwd = ref(false);
const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
});

async function onSubmitPwd() {
  if (!pwdForm.oldPassword || !pwdForm.newPassword) {
    return showToast('请填写完整密码', 'error');
  }
  if (pwdForm.newPassword.length < 6) {
    return showToast('新密码至少 6 位', 'error');
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    return showToast('两次输入的新密码不一致', 'error');
  }
  savingPwd.value = true;
  try {
    await apiRequest('/api/admin/auth/password', {
      method: 'PUT',
      body: JSON.stringify({
        oldPassword: pwdForm.oldPassword,
        newPassword: pwdForm.newPassword,
      }),
    });
    showToast('密码修改成功', 'success');
    pwdForm.oldPassword = '';
    pwdForm.newPassword = '';
    pwdForm.confirmPassword = '';
  } catch (err) {
    showToast(err instanceof Error ? err.message : '修改失败', 'error');
  } finally {
    savingPwd.value = false;
  }
}

onMounted(() => {
  void Promise.all([fetchNotices(), fetchFeedbacks(), fetchSupport()]);
});

onBeforeUnmount(() => {
  if (previewTimer) clearInterval(previewTimer);
});
</script>

<template>
  <div class="space-y-5">
    <!-- Clean Page Header (Navigation lives in the left sidebar) -->
    <div>
      <div class="text-xs font-semibold text-[#94A3B8] mb-1">运营管理 / {{ pageHeader.title }}</div>
      <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">{{ pageHeader.title }}</h1>
      <p class="text-xs text-[#64748B] mt-0.5">{{ pageHeader.desc }}</p>
    </div>

    <!-- ===================== Tab 1: 公告管理 ===================== -->
    <div v-if="activeTab === 'notices'" class="space-y-5">
      <div class="mp-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <span class="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
          <span class="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[11px] font-extrabold shrink-0">前端轮播预览</span>
          <span v-if="currentPreviewNotice" class="text-xs font-semibold text-[#334155] truncate">
            {{ currentPreviewNotice.content }}
          </span>
          <span v-else class="text-xs text-[#94A3B8]">暂无已启用公告（前端公告条将自动隐藏）</span>
        </div>
        <span v-if="activeNotices.length > 1" class="text-xs text-[#94A3B8] tabular shrink-0">
          共 {{ activeNotices.length }} 条启用 · 第 {{ (previewIdx % activeNotices.length) + 1 }}/{{ activeNotices.length }} 条
        </span>
      </div>

      <form class="mp-card rounded-2xl p-5 space-y-3.5 text-xs" @submit.prevent="submitNotice">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-[#0B1324]">
            {{ editingNoticeId ? `编辑公告 #${editingNoticeId}` : '新增公告' }}
          </h2>
          <button
            v-if="editingNoticeId"
            type="button"
            class="text-xs font-semibold text-[#64748B] hover:text-[#0B1324] cursor-pointer"
            @click="resetNoticeForm"
          >
            取消编辑
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <input
            v-model="noticeForm.content"
            type="text"
            maxlength="300"
            placeholder="输入公告文案，如：防走丢 · 关注公众号「猴子考研」"
            class="flex-1 min-w-[240px] h-10 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white transition"
          />
          <div class="flex items-center gap-1.5">
            <span class="text-[#64748B] font-semibold">排序</span>
            <input
              v-model.number="noticeForm.sort"
              type="number"
              class="w-20 h-10 px-2.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none text-center tabular"
            />
          </div>
          <select
            v-model.number="noticeForm.status"
            class="h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] font-semibold text-[#0B1324] outline-none"
          >
            <option :value="1">启用展示</option>
            <option :value="0">暂存停用</option>
          </select>
          <button
            type="submit"
            :disabled="savingNotice"
            class="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold cursor-pointer"
          >
            {{ savingNotice ? '保存中...' : editingNoticeId ? '保存修改' : '+ 添加公告' }}
          </button>
        </div>
      </form>

      <div class="mp-card rounded-2xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse min-w-[660px] text-xs">
            <thead>
              <tr class="bg-[#F8FAFD] border-b border-[#0B1324]/[0.07] text-[#64748B]">
                <th class="py-3 px-4 font-semibold w-28">排序号</th>
                <th class="py-3 px-4 font-semibold">公告文案</th>
                <th class="py-3 px-4 font-semibold w-28">状态</th>
                <th class="py-3 px-4 font-semibold text-right w-40">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#0B1324]/[0.06]">
              <tr v-if="loadingNotices">
                <td colspan="4" class="py-10 text-center text-[#94A3B8]">加载中...</td>
              </tr>
              <tr v-else-if="!notices.length">
                <td colspan="4" class="py-10 text-center text-[#94A3B8]">暂无公告</td>
              </tr>
              <tr v-for="item in notices" :key="item.id" class="hover:bg-[#FAFBFD] transition">
                <td class="py-3.5 px-4">
                  <div class="inline-flex items-center gap-1.5 tabular font-bold text-[#0B1324]">
                    <span class="min-w-[28px]">{{ item.sort }}</span>
                    <button type="button" class="w-6 h-6 rounded-md bg-[#F1F5F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#64748B] cursor-pointer" @click="updateNoticeSort(item, 10)">↑</button>
                    <button type="button" class="w-6 h-6 rounded-md bg-[#F1F5F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#64748B] cursor-pointer" @click="updateNoticeSort(item, -10)">↓</button>
                  </div>
                </td>
                <td class="py-3.5 px-4 font-semibold text-[#0B1324]">{{ item.content }}</td>
                <td class="py-3.5 px-4">
                  <button
                    type="button"
                    class="px-2.5 py-1 rounded-full font-bold cursor-pointer transition"
                    :class="item.status === 1 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#F1F5F9] text-[#64748B]'"
                    @click="toggleNoticeStatus(item)"
                  >
                    {{ item.status === 1 ? '● 已启用' : '○ 已停用' }}
                  </button>
                </td>
                <td class="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                  <button type="button" class="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer" @click="startEditNotice(item)">编辑</button>
                  <button type="button" class="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] font-bold cursor-pointer" @click="deleteNotice(item)">删除</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ===================== Tab 2: 反馈管理 ===================== -->
    <div v-else-if="activeTab === 'feedbacks'" class="space-y-4">
      <!-- Filter Bar -->
      <div class="mp-card rounded-2xl p-4 flex flex-wrap items-center gap-2.5 text-xs">
        <select
          v-model="fbFilter.status"
          class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] font-semibold text-[#0B1324] outline-none"
          @change="fetchFeedbacks(true)"
        >
          <option value="">状态：全部</option>
          <option :value="0">待处理</option>
          <option :value="1">处理中</option>
          <option :value="2">已解决</option>
          <option :value="3">已忽略</option>
        </select>

        <select
          v-model="fbFilter.feedbackType"
          class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] font-semibold text-[#0B1324] outline-none"
          @change="fetchFeedbacks(true)"
        >
          <option value="">类型：全部</option>
          <option :value="6">链接失效</option>
          <option :value="5">求资料</option>
          <option :value="2">内容/BUG</option>
          <option :value="1">功能建议</option>
          <option :value="4">其他</option>
        </select>

        <div class="flex-1 min-w-[200px] flex items-center gap-2">
          <input
            v-model="fbFilter.keyword"
            type="text"
            placeholder="搜索反馈内容、联系方式或标题..."
            class="flex-1 h-9 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] outline-none focus:border-[#2563EB] focus:bg-white"
            @keyup.enter="fetchFeedbacks(true)"
          />
          <button
            type="button"
            class="h-9 px-4 rounded-xl bg-[#0B1324] text-white font-bold cursor-pointer"
            @click="fetchFeedbacks(true)"
          >
            搜索
          </button>
        </div>
      </div>

      <!-- Feedback Table -->
      <div class="mp-card rounded-2xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr class="bg-[#F8FAFD] border-b border-[#0B1324]/[0.07] text-[#64748B]">
                <th class="py-3 px-4 font-semibold w-28">类型 / 来源</th>
                <th class="py-3 px-4 font-semibold">反馈内容</th>
                <th class="py-3 px-4 font-semibold w-40">联系方式 / 时间</th>
                <th class="py-3 px-4 font-semibold w-28">状态</th>
                <th class="py-3 px-4 font-semibold text-right w-36">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#0B1324]/[0.06]">
              <tr v-if="loadingFeedbacks">
                <td colspan="5" class="py-12 text-center text-[#94A3B8]">加载中...</td>
              </tr>
              <tr v-else-if="!feedbacks.length">
                <td colspan="5" class="py-12 text-center text-[#94A3B8]">暂无反馈记录</td>
              </tr>
              <tr v-for="item in feedbacks" :key="item.id" class="hover:bg-[#FAFBFD] transition align-top">
                <td class="py-3.5 px-4 space-y-1.5">
                  <span
                    class="inline-block px-2 py-0.5 rounded-md font-bold"
                    :class="(FEEDBACK_TYPE_MAP[item.feedbackType] || FEEDBACK_TYPE_MAP[4])!.cls"
                  >
                    {{ (FEEDBACK_TYPE_MAP[item.feedbackType] || FEEDBACK_TYPE_MAP[4])!.label }}
                  </span>
                  <div class="text-[11px] text-[#94A3B8]">
                    来源：{{ item.source === 'h5' ? 'Web/H5' : item.source === 'mp' ? '小程序' : item.source || '未知' }}
                  </div>
                </td>
                <td class="py-3.5 px-4 max-w-[380px] space-y-1.5">
                  <div class="font-bold text-[#0B1324]">{{ item.title }}</div>
                  <div class="text-[#334155] leading-relaxed whitespace-pre-line break-words">
                    {{ item.content }}
                  </div>
                  <div v-if="parseImages(item.images).length" class="flex flex-wrap gap-1.5 pt-1">
                    <a
                      v-for="(img, idx) in parseImages(item.images)"
                      :key="idx"
                      :href="resolveAssetUrl(img)"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <img :src="resolveAssetUrl(img)" alt="" class="w-12 h-12 rounded-lg object-cover border border-[#0B1324]/[0.1]" />
                    </a>
                  </div>
                  <div v-if="item.handleRemark" class="px-2.5 py-1.5 rounded-lg bg-[#F8FAFD] text-[#64748B]">
                    <span class="font-bold text-[#334155]">处理备注：</span>{{ item.handleRemark }}
                  </div>
                </td>
                <td class="py-3.5 px-4 space-y-1 text-[#64748B]">
                  <div class="font-semibold text-[#334155]">{{ item.contact || item.nickname || '匿名访客' }}</div>
                  <div class="text-[11px] text-[#94A3B8] tabular">{{ formatDateTime(item.createTime) }}</div>
                </td>
                <td class="py-3.5 px-4">
                  <span
                    class="inline-block px-2.5 py-1 rounded-full font-bold"
                    :class="(FEEDBACK_STATUS_MAP[item.status] || FEEDBACK_STATUS_MAP[0])!.cls"
                  >
                    {{ (FEEDBACK_STATUS_MAP[item.status] || FEEDBACK_STATUS_MAP[0])!.label }}
                  </span>
                </td>
                <td class="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                  <button
                    type="button"
                    class="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer hover:bg-[#DBEAFE]"
                    @click="openHandleModal(item)"
                  >
                    处理
                  </button>
                  <button
                    type="button"
                    class="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] font-bold cursor-pointer hover:bg-[#FEE2E2]"
                    @click="deleteFeedback(item)"
                  >
                    删除
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-[#0B1324]/[0.06] flex items-center justify-between text-xs text-[#64748B]">
          <span class="tabular">共 {{ feedbackTotal }} 条 · 第 {{ feedbackPage }} / {{ feedbackTotalPages }} 页</span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              :disabled="feedbackPage <= 1"
              class="px-3 py-1.5 rounded-lg border border-[#0B1324]/[0.1] disabled:opacity-40 cursor-pointer"
              @click="feedbackPage--; fetchFeedbacks()"
            >
              上一页
            </button>
            <button
              type="button"
              :disabled="feedbackPage >= feedbackTotalPages"
              class="px-3 py-1.5 rounded-lg border border-[#0B1324]/[0.1] disabled:opacity-40 cursor-pointer"
              @click="feedbackPage++; fetchFeedbacks()"
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      <!-- 处理反馈弹窗 -->
      <div
        v-if="handlingItem"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1324]/45 backdrop-blur-[2px]"
        @click="handlingItem = null"
      >
        <div class="w-full max-w-[460px] bg-white rounded-3xl p-6 space-y-4 shadow-2xl text-xs" @click.stop>
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-[#0B1324]">处理反馈 #{{ handlingItem.id }}</h3>
            <button type="button" class="w-7 h-7 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer" @click="handlingItem = null">×</button>
          </div>

          <div class="p-3 rounded-xl bg-[#F8FAFD] text-[#334155] leading-relaxed">
            <div class="font-bold text-[#0B1324] mb-1">{{ handlingItem.title }}</div>
            <div>{{ handlingItem.content }}</div>
          </div>

          <div>
            <label class="block font-bold text-[#334155] mb-1.5">处理状态</label>
            <select
              v-model.number="handleForm.status"
              class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] font-semibold outline-none"
            >
              <option :value="0">待处理</option>
              <option :value="1">处理中</option>
              <option :value="2">已解决</option>
              <option :value="3">已忽略</option>
            </select>
          </div>

          <div>
            <label class="block font-bold text-[#334155] mb-1.5">处理备注</label>
            <textarea
              v-model="handleForm.handleRemark"
              rows="3"
              placeholder="记录补链情况、已上传资料名等..."
              class="w-full p-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <button type="button" class="px-4 py-2 rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer" @click="handlingItem = null">取消</button>
            <button
              type="button"
              :disabled="savingHandle"
              class="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold cursor-pointer"
              @click="submitHandle"
            >
              {{ savingHandle ? '保存中...' : '保存结果' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ===================== Tab 3: 系统设置 ===================== -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <!-- 客服信息配置 -->
      <form class="mp-card rounded-2xl p-6 space-y-4 text-xs" @submit.prevent="saveSupport">
        <div>
          <h2 class="text-sm font-extrabold text-[#0B1324]">客服信息配置</h2>
          <p class="text-xs text-[#64748B] mt-0.5">配置 Web 端点击「客服」后展示的二维码、微信号与联系方式</p>
        </div>

        <div>
          <label class="block font-bold text-[#334155] mb-1.5">客服二维码图片（选填）</label>
          <div class="flex items-center gap-3">
            <img
              v-if="supportForm.qrcodeUrl"
              :src="resolveAssetUrl(supportForm.qrcodeUrl)"
              alt="客服二维码"
              class="w-16 h-16 rounded-xl object-cover border border-[#0B1324]/[0.1]"
            />
            <div class="flex-1 space-y-1.5">
              <input
                v-model="supportForm.qrcodeUrl"
                type="text"
                placeholder="上传后自动填充图片地址"
                class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
              />
              <label class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer">
                <span>{{ uploadingQr ? '上传中...' : '上传微信客服码' }}</span>
                <input type="file" accept="image/*" class="hidden" :disabled="uploadingQr" @change="handleQrUpload" />
              </label>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block font-bold text-[#334155] mb-1.5">客服微信号</label>
            <input
              v-model="supportForm.wechatId"
              type="text"
              placeholder="例如：monkeys_kf"
              class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
          <div>
            <label class="block font-bold text-[#334155] mb-1.5">公众号名称</label>
            <input
              v-model="supportForm.officialAccount"
              type="text"
              placeholder="例如：猴子考研"
              class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label class="block font-bold text-[#334155] mb-1.5">联系邮箱</label>
          <input
            v-model="supportForm.email"
            type="text"
            placeholder="monkeys.xu@qq.com"
            class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div>
          <label class="block font-bold text-[#334155] mb-1.5">客服提示语</label>
          <textarea
            v-model="supportForm.tip"
            rows="2"
            placeholder="遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。"
            class="w-full p-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <button
          type="submit"
          :disabled="savingSupport"
          class="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold cursor-pointer"
        >
          {{ savingSupport ? '保存中...' : '保存客服配置' }}
        </button>
      </form>

      <!-- 修改管理员密码 -->
      <form class="mp-card rounded-2xl p-6 space-y-4 text-xs" @submit.prevent="onSubmitPwd">
        <div>
          <h2 class="text-sm font-extrabold text-[#0B1324]">修改管理员密码</h2>
          <p class="text-xs text-[#64748B] mt-0.5">定期更新高强度登录密码保障后台安全</p>
        </div>

        <div>
          <label class="block font-bold text-[#334155] mb-1.5">当前密码</label>
          <input
            v-model="pwdForm.oldPassword"
            type="password"
            class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <div>
          <label class="block font-bold text-[#334155] mb-1.5">新密码（至少 6 位）</label>
          <input
            v-model="pwdForm.newPassword"
            type="password"
            class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <div>
          <label class="block font-bold text-[#334155] mb-1.5">确认新密码</label>
          <input
            v-model="pwdForm.confirmPassword"
            type="password"
            class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          :disabled="savingPwd"
          class="px-5 py-2.5 rounded-xl bg-[#0B1324] hover:bg-[#1E293B] disabled:opacity-50 text-white font-bold cursor-pointer"
        >
          {{ savingPwd ? '提交中...' : '更新密码' }}
        </button>
      </form>
    </div>
  </div>
</template>
