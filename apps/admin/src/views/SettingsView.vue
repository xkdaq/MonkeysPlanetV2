<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { SiteNoticeDTO } from '@mp/shared';
import { apiRequest } from '../api/client';
import { showToast } from '../composables/useToast';

const savingNotice = ref(false);
const noticeForm = reactive<SiteNoticeDTO>({
  enabled: true,
  content: '',
});

const savingPwd = ref(false);
const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
});

async function loadNotice() {
  try {
    const data = await apiRequest<SiteNoticeDTO>('/api/admin/notice');
    noticeForm.enabled = data.enabled;
    noticeForm.content = data.content;
  } catch (err) {
    showToast(err instanceof Error ? err.message : '读取公告配置失败', 'error');
  }
}

async function saveNotice() {
  savingNotice.value = true;
  try {
    const res = await apiRequest<SiteNoticeDTO>('/api/admin/notice', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: noticeForm.enabled,
        content: noticeForm.content.trim(),
      }),
    });
    noticeForm.enabled = res.enabled;
    noticeForm.content = res.content;
    showToast('首页公告已保存并实时生效', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存公告失败', 'error');
  } finally {
    savingNotice.value = false;
  }
}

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

onMounted(loadNotice);
</script>

<template>
  <div class="space-y-6 max-w-[640px]">
    <div>
      <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">公告与设置</h1>
      <p class="text-xs text-[#64748B] mt-0.5">配置首页顶部公告条以及管理员账号密码</p>
    </div>

    <!-- 首页公告配置 -->
    <form class="mp-card rounded-2xl p-6 space-y-4 text-xs" @submit.prevent="saveNotice">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-extrabold text-[#0B1324]">首页顶部公告</h2>
          <p class="text-xs text-[#64748B] mt-0.5">保存后 H5 / Web 端首页顶部公告条会立即更新</p>
        </div>

        <button
          type="button"
          class="px-3 py-1.5 rounded-full font-bold cursor-pointer transition"
          :class="noticeForm.enabled ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F1F5F9] text-[#64748B]'"
          @click="noticeForm.enabled = !noticeForm.enabled"
        >
          {{ noticeForm.enabled ? '● 已开启展示' : '○ 已隐藏' }}
        </button>
      </div>

      <div>
        <label class="block font-bold text-[#334155] mb-1.5">公告文案</label>
        <input
          v-model="noticeForm.content"
          type="text"
          maxlength="300"
          placeholder="例如：防走丢 · 关注公众号「猴子考研」，资料持续更新中"
          class="w-full h-10 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] outline-none focus:border-[#2563EB] focus:bg-white transition"
        />
      </div>

      <!-- 实时效果预览 -->
      <div v-if="noticeForm.enabled && noticeForm.content.trim()" class="space-y-1.5">
        <div class="text-[11px] font-semibold text-[#94A3B8]">前端展示预览</div>
        <div class="px-3.5 py-2.5 rounded-xl bg-[#F8FAFD] border border-[#0B1324]/[0.07] flex items-center gap-2">
          <span class="w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0" />
          <span class="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[11px] font-extrabold shrink-0">公告</span>
          <span class="text-xs font-semibold text-[#334155]">{{ noticeForm.content.trim() }}</span>
        </div>
      </div>

      <button
        type="submit"
        :disabled="savingNotice"
        class="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold cursor-pointer"
      >
        {{ savingNotice ? '保存中...' : '保存公告' }}
      </button>
    </form>

    <!-- 修改密码 -->
    <form class="mp-card rounded-2xl p-6 space-y-4 text-xs" @submit.prevent="onSubmitPwd">
      <div>
        <h2 class="text-sm font-extrabold text-[#0B1324]">修改管理员密码</h2>
        <p class="text-xs text-[#64748B] mt-0.5">建议定期更新高强度登录密码</p>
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
</template>
