export interface HistoryEntry {
  id: number;
  title: string;
  subjectName: string | null;
  visitedAt: number;
}

const HISTORY_KEY = 'mp_v2_h5_history';
const MAX_ITEMS = 30;

export function getHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushHistory(entry: Omit<HistoryEntry, 'visitedAt'>): void {
  const current = getHistory().filter((item) => item.id !== entry.id);
  current.unshift({ ...entry, visitedAt: Date.now() });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(current.slice(0, MAX_ITEMS)));
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 微信内置浏览器部分机型 fallback 到 textarea 复制
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
