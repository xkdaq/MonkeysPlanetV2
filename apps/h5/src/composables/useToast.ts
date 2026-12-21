import { ref } from 'vue';

export const toastText = ref('');
let timer: ReturnType<typeof setTimeout> | null = null;

export function showToast(msg: string, ms = 1800) {
  toastText.value = msg;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    toastText.value = '';
  }, ms);
}
