<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { MaterialCategoryDTO, MaterialSubjectDTO } from '@mp/shared';
import { apiRequest } from '../api/client';
import { showToast } from '../composables/useToast';

const subjects = ref<MaterialSubjectDTO[]>([]);
const categories = ref<MaterialCategoryDTO[]>([]);
const activeSubjectId = ref<number | null>(null);

const subForm = reactive({ id: null as number | null, name: '', code: '', sort: 0, status: 1 });
const catForm = reactive({ id: null as number | null, name: '', code: '', sort: 0, status: 1 });

const visibleCategories = computed(() => {
  if (!activeSubjectId.value) return categories.value;
  return categories.value.filter((c) => c.subjectId === activeSubjectId.value);
});

async function loadAll() {
  const [s, c] = await Promise.all([
    apiRequest<MaterialSubjectDTO[]>('/api/admin/subjects'),
    apiRequest<MaterialCategoryDTO[]>('/api/admin/categories'),
  ]);
  subjects.value = s;
  categories.value = c;
  if (!activeSubjectId.value && s.length > 0) {
    activeSubjectId.value = s[0]!.id;
  }
}

async function saveSubject() {
  if (!subForm.name.trim()) return showToast('请输入科目名称', 'error');
  try {
    if (subForm.id) {
      await apiRequest(`/api/admin/subjects/${subForm.id}`, {
        method: 'PUT',
        body: JSON.stringify(subForm),
      });
      showToast('科目已更新', 'success');
    } else {
      await apiRequest('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify(subForm),
      });
      showToast('科目已新增', 'success');
    }
    Object.assign(subForm, { id: null, name: '', code: '', sort: 0, status: 1 });
    await loadAll();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  }
}

function editSubject(s: MaterialSubjectDTO) {
  Object.assign(subForm, { id: s.id, name: s.name, code: s.code, sort: s.sort, status: s.status });
}

async function toggleSubjectStatus(s: MaterialSubjectDTO) {
  const nextStatus = s.status === 1 ? 0 : 1;
  try {
    await apiRequest(`/api/admin/subjects/${s.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: s.name,
        code: s.code,
        sort: s.sort,
        status: nextStatus,
      }),
    });
    s.status = nextStatus;
    showToast(nextStatus === 1 ? '科目已启用' : '科目已停用（前台隐藏）', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

async function deleteSubject(s: MaterialSubjectDTO) {
  if (!window.confirm(`确定删除科目「${s.name}」吗？`)) return;
  try {
    await apiRequest(`/api/admin/subjects/${s.id}`, { method: 'DELETE' });
    showToast('已删除科目', 'success');
    if (activeSubjectId.value === s.id) activeSubjectId.value = null;
    await loadAll();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '删除失败', 'error');
  }
}

async function saveCategory() {
  if (!activeSubjectId.value) return showToast('请先在左侧选择一个科目', 'error');
  if (!catForm.name.trim()) return showToast('请输入分类名称', 'error');
  try {
    const payload = { ...catForm, subjectId: activeSubjectId.value };
    if (catForm.id) {
      await apiRequest(`/api/admin/categories/${catForm.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('分类已更新', 'success');
    } else {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('分类已新增', 'success');
    }
    Object.assign(catForm, { id: null, name: '', code: '', sort: 0, status: 1 });
    await loadAll();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败', 'error');
  }
}

function editCategory(c: MaterialCategoryDTO) {
  activeSubjectId.value = c.subjectId;
  Object.assign(catForm, { id: c.id, name: c.name, code: c.code, sort: c.sort, status: c.status });
}

async function toggleCategoryStatus(c: MaterialCategoryDTO) {
  const nextStatus = c.status === 1 ? 0 : 1;
  try {
    await apiRequest(`/api/admin/categories/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        subjectId: c.subjectId,
        name: c.name,
        code: c.code,
        sort: c.sort,
        status: nextStatus,
      }),
    });
    c.status = nextStatus;
    showToast(nextStatus === 1 ? '分类已启用' : '分类已停用（前台隐藏）', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

async function deleteCategory(c: MaterialCategoryDTO) {
  if (!window.confirm(`确定删除分类「${c.name}」吗？`)) return;
  try {
    await apiRequest(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
    showToast('已删除分类', 'success');
    await loadAll();
  } catch (err) {
    showToast(err instanceof Error ? err.message : '删除失败', 'error');
  }
}

onMounted(loadAll);
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">科目与二级分类</h1>
      <p class="text-xs text-[#64748B] mt-0.5">左侧选择一级科目，右侧直接管理该科目下的二级分类</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Left: Subjects -->
      <div class="mp-card rounded-2xl p-5 space-y-4">
        <h2 class="text-sm font-extrabold text-[#0B1324]">一级科目</h2>

        <form class="flex flex-wrap gap-2" @submit.prevent="saveSubject">
          <input
            v-model="subForm.name"
            type="text"
            placeholder="科目名称（如 考研政治）"
            class="flex-1 min-w-[140px] h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-xs outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <input
            v-model.number="subForm.sort"
            type="number"
            placeholder="排序"
            class="w-20 h-9 px-2.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-xs outline-none"
          />
          <button type="submit" class="h-9 px-3.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer">
            {{ subForm.id ? '保存修改' : '+ 新增' }}
          </button>
          <button
            v-if="subForm.id"
            type="button"
            class="h-9 px-2.5 rounded-xl bg-[#F1F5F9] text-[#64748B] text-xs font-bold cursor-pointer"
            @click="Object.assign(subForm, { id: null, name: '', code: '', sort: 0, status: 1 })"
          >
            取消
          </button>
        </form>

        <div class="divide-y divide-[#0B1324]/[0.06]">
          <div
            v-for="s in subjects"
            :key="s.id"
            class="py-3 px-3 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition"
            :class="activeSubjectId === s.id ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFD]'"
            @click="activeSubjectId = s.id"
          >
            <div>
              <div class="text-xs font-bold text-[#0B1324]">
                {{ s.name }}
                <span v-if="s.status !== 1" class="ml-1 text-[#94A3B8]">(停用)</span>
              </div>
              <div class="text-xs text-[#94A3B8] font-mono">code: {{ s.code }} · 排序 {{ s.sort }}</div>
            </div>
            <div class="flex items-center gap-1.5" @click.stop>
              <button
                type="button"
                class="px-2 py-1 rounded-lg text-xs font-bold cursor-pointer transition"
                :class="s.status === 1 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#F1F5F9] text-[#64748B]'"
                @click="toggleSubjectStatus(s)"
              >
                {{ s.status === 1 ? '启用中' : '已停用' }}
              </button>
              <button type="button" class="px-2.5 py-1 rounded-lg bg-white border border-[#0B1324]/[0.08] text-xs font-semibold text-[#2563EB] cursor-pointer" @click="editSubject(s)">编辑</button>
              <button type="button" class="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] cursor-pointer" @click="deleteSubject(s)">删除</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: Categories -->
      <div class="mp-card rounded-2xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-[#0B1324]">
            二级分类
            <span v-if="activeSubjectId" class="text-[#2563EB] font-bold ml-1">
              · {{ subjects.find((s) => s.id === activeSubjectId)?.name }}
            </span>
          </h2>
        </div>

        <form class="flex flex-wrap gap-2" @submit.prevent="saveCategory">
          <input
            v-model="catForm.name"
            type="text"
            placeholder="分类名称（如 历年真题）"
            class="flex-1 min-w-[140px] h-9 px-3 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-xs outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <input
            v-model.number="catForm.sort"
            type="number"
            placeholder="排序"
            class="w-20 h-9 px-2.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-xs outline-none"
          />
          <button type="submit" class="h-9 px-3.5 rounded-xl bg-[#0B1324] text-white text-xs font-bold cursor-pointer">
            {{ catForm.id ? '保存修改' : '+ 新增' }}
          </button>
          <button
            v-if="catForm.id"
            type="button"
            class="h-9 px-2.5 rounded-xl bg-[#F1F5F9] text-[#64748B] text-xs font-bold cursor-pointer"
            @click="Object.assign(catForm, { id: null, name: '', code: '', sort: 0, status: 1 })"
          >
            取消
          </button>
        </form>

        <div v-if="!visibleCategories.length" class="py-10 text-center text-xs text-[#94A3B8]">
          当前科目下暂无二级分类
        </div>
        <div v-else class="divide-y divide-[#0B1324]/[0.06]">
          <div
            v-for="c in visibleCategories"
            :key="c.id"
            class="py-3 px-2 flex items-center justify-between gap-2"
          >
            <div>
              <div class="text-xs font-bold text-[#0B1324]">
                {{ c.name }}
                <span v-if="c.status !== 1" class="ml-1 text-[#94A3B8]">(停用)</span>
              </div>
              <div class="text-xs text-[#94A3B8] font-mono">code: {{ c.code }} · 排序 {{ c.sort }}</div>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="px-2 py-1 rounded-lg text-xs font-bold cursor-pointer transition"
                :class="c.status === 1 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#F1F5F9] text-[#64748B]'"
                @click="toggleCategoryStatus(c)"
              >
                {{ c.status === 1 ? '启用中' : '已停用' }}
              </button>
              <button type="button" class="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] cursor-pointer" @click="editCategory(c)">编辑</button>
              <button type="button" class="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] cursor-pointer" @click="deleteCategory(c)">删除</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
