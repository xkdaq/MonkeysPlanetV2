<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { apiRequest, setAuthSession } from '../api/client';
import BrandLogo from '../components/BrandLogo.vue';
import { showToast } from '../composables/useToast';

const router = useRouter();
const username = ref('admin');
const password = ref('');
const loading = ref(false);

async function onSubmit() {
  if (!username.value.trim() || !password.value) {
    showToast('请输入账号和密码', 'error');
    return;
  }
  loading.value = true;
  try {
    const res = await apiRequest<{
      token: string;
      user: { id: number; username: string; nickname: string };
    }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: username.value.trim(),
        password: password.value,
      }),
    });
    setAuthSession(res.token, res.user);
    showToast('登录成功', 'success');
    router.replace('/dashboard');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '登录失败', 'error');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div
    class="min-h-screen flex items-center justify-center p-4"
    style="background: radial-gradient(circle at 50% -120px, rgba(37, 99, 235, 0.14), transparent 340px), #F5F8FC;"
  >
    <div class="mp-card w-full max-w-[400px] rounded-3xl p-8">
      <div class="flex flex-col items-center text-center mb-7">
        <BrandLogo :size="56" class="shadow-lg rounded-2xl mb-3.5" />
        <h1 class="text-xl font-extrabold tracking-tight text-[#0B1324]">猴哥星球 · 管理后台</h1>
        <p class="text-xs text-[#64748B] mt-1">资料管理与多端访问统计中心</p>
      </div>

      <form class="space-y-4" @submit.prevent="onSubmit">
        <div>
          <label class="block text-xs font-bold text-[#334155] mb-1.5">管理员账号</label>
          <input
            v-model="username"
            type="text"
            autocomplete="username"
            placeholder="请输入账号"
            class="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-sm text-[#0B1324] outline-none focus:border-[#2563EB] focus:bg-white transition"
          />
        </div>

        <div>
          <label class="block text-xs font-bold text-[#334155] mb-1.5">密码</label>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="请输入密码"
            class="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FC] border border-[#0B1324]/[0.1] text-sm text-[#0B1324] outline-none focus:border-[#2563EB] focus:bg-white transition"
          />
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-bold transition cursor-pointer shadow-sm mt-2"
        >
          {{ loading ? '正在验证...' : '登录后台' }}
        </button>
      </form>
    </div>
  </div>
</template>
