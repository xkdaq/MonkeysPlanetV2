<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number;
  }>(),
  { size: 36 },
);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="shrink-0"
  >
    <defs>
      <linearGradient id="mpNavyLogo" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop stop-color="#0F172A" />
        <stop offset="1" stop-color="#1E293B" />
      </linearGradient>
      <linearGradient id="mpOrbLogo" x1="19" y1="19" x2="45" y2="45" gradientUnits="userSpaceOnUse">
        <stop stop-color="#3B82F6" />
        <stop offset="1" stop-color="#1D4ED8" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="url(#mpNavyLogo)" />
    <circle cx="32" cy="32" r="13.5" fill="url(#mpOrbLogo)" />
    <ellipse
      cx="32"
      cy="32"
      rx="24"
      ry="8.5"
      transform="rotate(-24 32 32)"
      stroke="#FFFFFF"
      stroke-width="3.2"
    />
    <path
      d="M47 14.5L48.7 19L53.2 20.7L48.7 22.4L47 26.9L45.3 22.4L40.8 20.7L45.3 19L47 14.5Z"
      fill="#38BDF8"
    />
  </svg>
</template>
