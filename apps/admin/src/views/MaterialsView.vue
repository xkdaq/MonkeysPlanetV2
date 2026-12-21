<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import type {
  MaterialCategoryDTO,
  MaterialDetailDTO,
  MaterialListItemDTO,
  MaterialSubjectDTO,
  PaginatedResult,
} from '@mp/shared';
import { apiRequest, buildQuery, resolveAssetUrl } from '../api/client';
import RichTextEditor from '../components/RichTextEditor.vue';
import { showToast } from '../composables/useToast';

const subjects = ref<MaterialSubjectDTO[]>([]);
const allCategories = ref<MaterialCategoryDTO[]>([]);
const list = ref<MaterialListItemDTO[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 15;
const loading = ref(false);

const filters = reactive({
  subjectId: '' as string | number,
  categoryId: '' as string | number,
  status: '' as string | number,
  isTop: '' as string | number,
  keyword: '',
});

const drawerOpen = ref(false);
const saving = ref(false);
const uploading = ref(false);
const editingId = ref<number | null>(null);

const form = reactive({
  title: '',
  subjectId: '' as string | number,
  categoryId: '' as string | number,
  coverImage: '',
  baiduUrl: '',
  baiduCode: '',
  quarkUrl: '',
  quarkCode: '',
  linkRemark: '',
  content: '',
  isTop: 0,
  sort: 0,
  status: 1,
});

const filterCategories = computed(() => {
  if (!filters.subjectId) return allCategories.value;
  return allCategories.value.filter((c) => c.subjectId === Number(filters.subjectId));
});

const formCategories = computed(() => {
  if (!form.subjectId) return allCategories.value;
  return allCategories.value.filter((c) => c.subjectId === Number(form.subjectId));
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

async function loadOptions() {
  const [subData, catData] = await Promise.all([
    apiRequest<MaterialSubjectDTO[]>('/api/admin/subjects'),
    apiRequest<MaterialCategoryDTO[]>('/api/admin/categories'),
  ]);
  subjects.value = subData;
  allCategories.value = catData;
}

async function fetchList(resetPage = false) {
  if (resetPage) page.value = 1;
  loading.value = true;
  try {
    const q = buildQuery({
      subjectId: filters.subjectId || undefined,
      categoryId: filters.categoryId || undefined,
      status: filters.status === '' ? undefined : filters.status,
      isTop: filters.isTop === '' ? undefined : filters.isTop,
      keyword: filters.keyword.trim() || undefined,
      page: page.value,
      pageSize,
    });
    const res = await apiRequest<PaginatedResult<MaterialListItemDTO>>(
      `/api/admin/materials${q}`,
    );
    list.value = res.list;
    total.value = res.total;
  } catch (err) {
    showToast(err instanceof Error ? err.message : '加载资料失败', 'error');
  } finally {
    loading.value = false;
  }
}

watch(
  () => filters.subjectId,
  () => {
    filters.categoryId = '';
    fetchList(true);
  },
);

function resetForm() {
  editingId.value = null;
  form.title = '';
  form.subjectId = subjects.value[0]?.id ?? '';
  form.categoryId = '';
  form.coverImage = '';
  form.baiduUrl = '';
  form.baiduCode = '';
  form.quarkUrl = '';
  form.quarkCode = '';
  form.linkRemark = '';
  form.content = '';
  form.isTop = 0;
  form.sort = 0;
  form.status = 1;
}

function openCreate() {
  resetForm();
  drawerOpen.value = true;
}

async function openEdit(id: number) {
  try {
    const detail = await apiRequest<MaterialDetailDTO>(`/api/admin/materials/${id}`);
    editingId.value = detail.id;
    form.title = detail.title;
    form.subjectId = detail.subjectId ?? '';
    form.categoryId = detail.categoryId ?? '';
    form.coverImage = detail.coverImage || '';
    form.baiduUrl = detail.baiduUrl || '';
    form.baiduCode = detail.baiduCode || '';
    form.quarkUrl = detail.quarkUrl || '';
    form.quarkCode = detail.quarkCode || '';
    form.linkRemark = detail.linkRemark || '';
    form.content = detail.content || '';
    form.isTop = detail.isTop;
    form.sort = detail.sort;
    form.status = detail.status;
    drawerOpen.value = true;
  } catch (err) {
    showToast(err instanceof Error ? err.message : '读取资料详情失败', 'error');
  }
}

async function handleCoverUpload(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiRequest<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: fd,
    });
    form.coverImage = res.url;
    showToast('封面上传成功', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '上传失败', 'error');
  } finally {
    uploading.value = false;
    input.value = '';
  }
}

async function saveMaterial() {
  if (!form.title.trim()) {
    showToast('请输入资料标题', 'error');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      title: form.title.trim(),
      subjectId: form.subjectId ? Number(form.subjectId) : null,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      coverImage: form.coverImage.trim() || null,
      baiduUrl: form.baiduUrl.trim() || null,
      baiduCode: form.baiduCode.trim() || null,
      quarkUrl: form.quarkUrl.trim() || null,
      quarkCode: form.quarkCode.trim() || null,
      linkRemark: form.linkRemark.trim() || null,
      content: form.content || null,
      isTop: form.isTop,
      sort: Number(form.sort) || 0,
      status: form.status,
    };

    if (editingId.value) {
      await apiRequest(`/api/admin/materials/${editingId.value}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('资料已更新', 'success');
    } else {
      await apiRequest('/api/admin/materials', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('资料已创建', 'success');
    }
    drawerOpen.value = false;
    fetchList();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    saving.value = false;
  }
}

async function quickToggle(item: MaterialListItemDTO, field: 'status' | 'isTop') {
  const nextVal = item[field] === 1 ? 0 : 1;
  try {
    await apiRequest(`/api/admin/materials/${item.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: nextVal }),
    });
    item[field] = nextVal;
    showToast(
      field === 'status'
        ? nextVal === 1
          ? '已上架'
          : '已下架'
        : nextVal === 1
          ? '已置顶（将展示在顶部横滑精选栏）'
          : '已取消置顶',
      'success',
    );
  } catch (err) {
    showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

async function removeItem(item: MaterialListItemDTO) {
  if (!window.confirm(`确定永久删除资料「${item.title}」吗？`)) return;
  try {
    await apiRequest(`/api/admin/materials/${item.id}`, { method: 'DELETE' });
    showToast('已删除', 'success');
    fetchList();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '删除失败', 'error');
  }
}

onMounted(async () => {
  await loadOptions();
  await fetchList();
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">资料管理</h1>
        <p class="text-xs text-[#64748B] mt-0.5">置顶资料会自动进入 H5 / 小程序顶部的「置顶精选横滑栏」（建议保持 4~6 条）</p>
      </div>
      <button
        type="button"
        class="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition cursor-pointer"
        @click="openCreate"
      >
        + 新增资料
      </button>
    </div>

    <!-- Filter Card -->
    <div class="mp-card rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
      <select
        v-model="filters.subjectId"
        class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] text-xs font-semibold text-[#0B1324] outline-none"
      >
        <option value="">全部科目</option>
        <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>

      <select
        v-model="filters.categoryId"
        class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] text-xs font-semibold text-[#0B1324] outline-none"
        @change="fetchList(true)"
      >
        <option value="">全部分类</option>
        <option v-for="c in filterCategories" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>

      <select
        v-model="filters.isTop"
        class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] text-xs font-semibold text-[#0B1324] outline-none"
        @change="fetchList(true)"
      >
        <option value="">置顶：全部</option>
        <option :value="1">仅看置顶</option>
        <option :value="0">仅看普通</option>
      </select>

      <select
        v-model="filters.status"
        class="h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] text-xs font-semibold text-[#0B1324] outline-none"
        @change="fetchList(true)"
      >
        <option value="">状态：全部</option>
        <option :value="1">已上架</option>
        <option :value="0">已下架</option>
      </select>

      <div class="flex-1 min-w-[200px] flex items-center gap-2">
        <input
          v-model="filters.keyword"
          type="text"
          placeholder="搜索资料标题、科目或分类..."
          class="flex-1 h-9 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.08] text-xs text-[#0B1324] outline-none focus:border-[#2563EB] focus:bg-white"
          @keyup.enter="fetchList(true)"
        />
        <button
          type="button"
          class="h-9 px-4 rounded-xl bg-[#0B1324] text-white text-xs font-bold cursor-pointer"
          @click="fetchList(true)"
        >
          搜索
        </button>
      </div>
    </div>

    <!-- Table -->
    <div class="mp-card rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr class="bg-[#F8FAFD] border-b border-[#0B1324]/[0.07] text-xs text-[#64748B]">
              <th class="py-3 px-4 font-semibold">资料信息</th>
              <th class="py-3 px-4 font-semibold">科目 / 分类</th>
              <th class="py-3 px-4 font-semibold">网盘状态</th>
              <th class="py-3 px-4 font-semibold">置顶 / 上架</th>
              <th class="py-3 px-4 font-semibold">排序</th>
              <th class="py-3 px-4 font-semibold text-right">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#0B1324]/[0.06] text-xs">
            <tr v-if="loading">
              <td colspan="6" class="py-12 text-center text-[#94A3B8]">加载中...</td>
            </tr>
            <tr v-else-if="!list.length">
              <td colspan="6" class="py-12 text-center text-[#94A3B8]">暂无匹配的资料</td>
            </tr>
            <tr v-for="item in list" :key="item.id" class="hover:bg-[#FAFBFD] transition">
              <td class="py-3.5 px-4 max-w-[360px]">
                <div class="flex items-center gap-3">
                  <img
                    v-if="item.coverImage"
                    :src="resolveAssetUrl(item.coverImage)"
                    alt=""
                    class="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#0B1324]/[0.07]"
                  />
                  <div
                    v-else
                    class="w-11 h-11 rounded-xl shrink-0 bg-[#EFF6FF] text-[#1D4ED8] border border-[#2563EB]/15 flex items-center justify-center font-extrabold text-sm"
                  >
                    {{ (item.subjectName || item.title).slice(0, 1) }}
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span v-if="item.isTop === 1" class="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] font-bold shrink-0">置顶</span>
                      <span class="font-bold text-[#0B1324] truncate">{{ item.title }}</span>
                    </div>
                    <div class="text-[#94A3B8] mt-0.5">ID #{{ item.id }}</div>
                  </div>
                </div>
              </td>
              <td class="py-3.5 px-4">
                <div class="font-semibold text-[#334155]">{{ item.subjectName || '未分类' }}</div>
                <div class="text-[#94A3B8] mt-0.5">{{ item.categoryName || '—' }}</div>
              </td>
              <td class="py-3.5 px-4">
                <div class="flex items-center gap-1.5">
                  <span
                    class="px-2 py-0.5 rounded-md font-bold"
                    :class="item.hasBaidu ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F1F5F9] text-[#94A3B8] opacity-50'"
                  >
                    百度
                  </span>
                  <span
                    class="px-2 py-0.5 rounded-md font-bold"
                    :class="item.hasQuark ? 'bg-[#EEF2FF] text-[#4F46E5]' : 'bg-[#F1F5F9] text-[#94A3B8] opacity-50'"
                  >
                    夸克
                  </span>
                </div>
              </td>
              <td class="py-3.5 px-4">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    class="px-2.5 py-1 rounded-full font-bold cursor-pointer transition"
                    :class="item.status === 1 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#F1F5F9] text-[#64748B]'"
                    @click="quickToggle(item, 'status')"
                  >
                    {{ item.status === 1 ? '● 已上架' : '○ 已下架' }}
                  </button>
                  <button
                    type="button"
                    class="px-2 py-1 rounded-lg border font-semibold cursor-pointer transition"
                    :class="
                      item.isTop === 1
                        ? 'border-[#2563EB]/30 bg-[#EFF6FF] text-[#2563EB]'
                        : 'border-[#0B1324]/[0.1] text-[#64748B]'
                    "
                    @click="quickToggle(item, 'isTop')"
                  >
                    {{ item.isTop === 1 ? '取消置顶' : '置顶' }}
                  </button>
                </div>
              </td>
              <td class="py-3.5 px-4 tabular font-semibold text-[#475569]">{{ item.sort }}</td>
              <td class="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                <button
                  type="button"
                  class="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer hover:bg-[#DBEAFE]"
                  @click="openEdit(item.id)"
                >
                  编辑
                </button>
                <button
                  type="button"
                  class="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] font-bold cursor-pointer hover:bg-[#FEE2E2]"
                  @click="removeItem(item)"
                >
                  删除
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="px-4 py-3 border-t border-[#0B1324]/[0.06] flex items-center justify-between text-xs text-[#64748B]">
        <span class="tabular">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            :disabled="page <= 1"
            class="px-3 py-1.5 rounded-lg border border-[#0B1324]/[0.1] disabled:opacity-40 cursor-pointer"
            @click="page--; fetchList()"
          >
            上一页
          </button>
          <button
            type="button"
            :disabled="page >= totalPages"
            class="px-3 py-1.5 rounded-lg border border-[#0B1324]/[0.1] disabled:opacity-40 cursor-pointer"
            @click="page++; fetchList()"
          >
            下一页
          </button>
        </div>
      </div>
    </div>

    <!-- Slide-over Editor Drawer (不响应遮罩误触关闭，防止写了一半的资料丢失) -->
    <div
      v-if="drawerOpen"
      class="fixed inset-0 z-50 flex justify-end bg-[#0B1324]/40 backdrop-blur-[2px]"
    >
      <div
        class="w-full max-w-[680px] bg-white h-full overflow-y-auto p-6 flex flex-col justify-between shadow-2xl"
      >
        <div class="space-y-4">
          <div class="flex items-center justify-between pb-3.5 border-b border-[#0B1324]/[0.08]">
            <h2 class="text-base font-extrabold text-[#0B1324]">
              {{ editingId ? `编辑资料 #${editingId}` : '新增资料' }}
            </h2>
            <button
              type="button"
              class="w-8 h-8 rounded-full bg-[#F1F5F9] text-[#64748B] font-bold cursor-pointer"
              @click="drawerOpen = false"
            >
              ×
            </button>
          </div>

          <div class="space-y-3.5 text-xs">
            <div>
              <label class="block font-bold text-[#334155] mb-1">资料标题 *</label>
              <input
                v-model="form.title"
                type="text"
                placeholder="输入清晰的资料标题"
                class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-[#334155] mb-1">所属科目</label>
                <select
                  v-model="form.subjectId"
                  class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                  @change="form.categoryId = ''"
                >
                  <option value="">不限 / 暂不选</option>
                  <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
              </div>
              <div>
                <label class="block font-bold text-[#334155] mb-1">二级分类</label>
                <select
                  v-model="form.categoryId"
                  class="w-full h-10 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                >
                  <option value="">暂不选</option>
                  <option v-for="c in formCategories" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>
            </div>

            <!-- Cover Image -->
            <div>
              <label class="block font-bold text-[#334155] mb-1">封面图（选填）</label>
              <div class="flex items-center gap-3">
                <img
                  v-if="form.coverImage"
                  :src="resolveAssetUrl(form.coverImage)"
                  alt=""
                  class="w-14 h-14 rounded-xl object-cover border border-[#0B1324]/[0.1]"
                />
                <div class="flex-1 space-y-1.5">
                  <input
                    v-model="form.coverImage"
                    type="text"
                    placeholder="/profile/upload/... 或图片 URL"
                    class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                  />
                  <label class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold cursor-pointer">
                    <span>{{ uploading ? '上传中...' : '上传本地图片' }}</span>
                    <input type="file" accept="image/*" class="hidden" :disabled="uploading" @change="handleCoverUpload" />
                  </label>
                </div>
              </div>
            </div>

            <!-- Baidu & Quark Pan Config -->
            <div class="rounded-2xl p-3.5 bg-[#F8FAFD] border border-[#0B1324]/[0.07] space-y-2.5">
              <div class="font-extrabold text-[#2563EB]">百度网盘配置</div>
              <input
                v-model="form.baiduUrl"
                type="text"
                placeholder="https://pan.baidu.com/s/..."
                class="w-full h-9 px-3 rounded-xl bg-white border border-[#0B1324]/[0.1] outline-none"
              />
              <input
                v-model="form.baiduCode"
                type="text"
                placeholder="提取码（如 abcd）"
                class="w-40 h-9 px-3 rounded-xl bg-white border border-[#0B1324]/[0.1] outline-none font-mono"
              />
            </div>

            <div class="rounded-2xl p-3.5 bg-[#F8FAFD] border border-[#0B1324]/[0.07] space-y-2.5">
              <div class="font-extrabold text-[#4F46E5]">夸克网盘配置</div>
              <input
                v-model="form.quarkUrl"
                type="text"
                placeholder="https://pan.quark.cn/s/..."
                class="w-full h-9 px-3 rounded-xl bg-white border border-[#0B1324]/[0.1] outline-none"
              />
              <input
                v-model="form.quarkCode"
                type="text"
                placeholder="提取码（选填）"
                class="w-40 h-9 px-3 rounded-xl bg-white border border-[#0B1324]/[0.1] outline-none font-mono"
              />
            </div>

            <div>
              <label class="block font-bold text-[#334155] mb-1">链接备注 / 温馨提示</label>
              <input
                v-model="form.linkRemark"
                type="text"
                placeholder="例如：建议先转存到自己网盘，避免链接失效"
                class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
              />
            </div>

            <div>
              <label class="block font-bold text-[#334155] mb-1.5">资料详情介绍（可视化图文编辑）</label>
              <RichTextEditor
                v-model="form.content"
                placeholder="直接编辑资料介绍，支持粘贴截图或点击「插入图片」..."
              />
            </div>

            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="block font-bold text-[#334155] mb-1">排序（越大越靠前）</label>
                <input
                  v-model.number="form.sort"
                  type="number"
                  class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                />
              </div>
              <div>
                <label class="block font-bold text-[#334155] mb-1">是否置顶</label>
                <select
                  v-model.number="form.isTop"
                  class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                >
                  <option :value="0">普通</option>
                  <option :value="1">置顶精选</option>
                </select>
              </div>
              <div>
                <label class="block font-bold text-[#334155] mb-1">上架状态</label>
                <select
                  v-model.number="form.status"
                  class="w-full h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none"
                >
                  <option :value="1">立即上架</option>
                  <option :value="0">暂存下架</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2.5 pt-4 mt-5 border-t border-[#0B1324]/[0.08]">
          <button
            type="button"
            class="px-4 py-2 rounded-xl bg-[#F1F5F9] text-[#475569] text-xs font-bold cursor-pointer"
            @click="drawerOpen = false"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="saving"
            class="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            @click="saveMaterial"
          >
            {{ saving ? '保存中...' : '保存资料' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
