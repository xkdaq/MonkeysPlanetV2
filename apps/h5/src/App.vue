<script setup lang="ts">
import { toastText } from './composables/useToast';
</script>

<template>
  <router-view v-slot="{ Component }">
    <keep-alive include="HomeView">
      <component :is="Component" />
    </keep-alive>
  </router-view>
  <div
    v-if="toastText"
    class="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100vw-32px)] px-4 py-2 rounded-2xl bg-[#0B1324]/90 text-white text-xs font-bold shadow-lg text-center break-words"
  >
    {{ toastText }}
  </div>
</template>
