<script setup lang="ts">
import { toasts } from './composables/useToast';
</script>

<template>
  <router-view />
  <div class="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 pointer-events-none">
    <div
      v-for="t in toasts"
      :key="t.id"
      class="px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg text-white"
      :class="
        t.type === 'error'
          ? 'bg-[#DC2626]'
          : t.type === 'success'
            ? 'bg-[#059669]'
            : 'bg-[#0B1324]'
      "
    >
      {{ t.message }}
    </div>
  </div>
</template>
