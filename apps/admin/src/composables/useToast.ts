import { ref } from 'vue';

export interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'error';
}

export const toasts = ref<ToastItem[]>([]);
let seed = 1;

export function showToast(
  message: string,
  type: 'info' | 'success' | 'error' = 'info',
  duration = 2400,
) {
  const id = seed++;
  toasts.value.push({ id, message, type });
  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }, duration);
}
