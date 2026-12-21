import './style.css';

const API_BASE = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE || 'https://api.monkeysxu.top').replace(/\/$/, '');
const STUDY_URL = (import.meta.env.VITE_STUDY_URL || 'https://study.monkeysxu.top').replace(/\/$/, '');

interface SubjectItem {
  id: number;
  name: string;
}

interface MaterialItem {
  id: number;
  title: string;
  subjectId: number | null;
  subjectName: string | null;
  categoryName: string | null;
  hasBaidu: boolean;
  hasQuark: boolean;
}

const ACCENTS = [
  { bar: '#2563EB', soft: '#EFF6FF', text: '#1D4ED8' },
  { bar: '#0284C7', soft: '#E0F2FE', text: '#0369A1' },
  { bar: '#4F46E5', soft: '#EEF2FF', text: '#4338CA' },
  { bar: '#0D9488', soft: '#F0FDFA', text: '#0F766E' },
  { bar: '#2563EB', soft: '#EFF6FF', text: '#1D4ED8' },
];

function getAccent(seed?: number | null) {
  return ACCENTS[Math.abs(Number(seed || 0)) % ACCENTS.length]!;
}

function getGlyph(subjectName?: string | null, title?: string): string {
  const s = (subjectName || '').trim();
  if (s.includes('数学')) return '数';
  if (s.includes('英语')) return '英';
  if (s.includes('政治')) return '政';
  if (s.includes('教育')) return '教';
  if (s.includes('专业')) return '专';
  if (s) return s.slice(0, 1);
  return (title || '资').replace(/^[【\[（(]+/, '').slice(0, 1) || '资';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Year
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// Toast helper
const toastEl = document.getElementById('toast');
let toastTimer: number | undefined;
function showToast(msg: string) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// Mobile Menu
const menuToggle = document.getElementById('menuToggle');
const mobileNav = document.getElementById('mobileNav');
menuToggle?.addEventListener('click', () => {
  const open = mobileNav?.classList.toggle('hidden') === false;
  menuToggle.setAttribute('aria-expanded', String(open));
});
document.querySelectorAll('.mobile-nav-link').forEach((link) => {
  link.addEventListener('click', () => {
    mobileNav?.classList.add('hidden');
    menuToggle?.setAttribute('aria-expanded', 'false');
  });
});

// WeChat Mini Program Dialog
const wechatDialog = document.getElementById('wechatDialog') as HTMLDialogElement | null;
const dialogClose = document.getElementById('dialogClose');

document.querySelectorAll('[data-wechat-trigger]').forEach((btn) => {
  btn.addEventListener('click', () => {
    mobileNav?.classList.add('hidden');
    wechatDialog?.showModal();
  });
});

dialogClose?.addEventListener('click', () => wechatDialog?.close());
wechatDialog?.addEventListener('click', (e) => {
  if (e.target === wechatDialog) wechatDialog.close();
});

// Official Account Copy (synced with backend support config)
let officialAccount = '猴子考研';
const officialNameText = document.getElementById('officialNameText');
const copyOfficialBtn = document.getElementById('copyOfficialBtn');

copyOfficialBtn?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(officialAccount);
    showToast(`已复制公众号「${officialAccount}」，去微信搜一搜关注吧`);
  } catch {
    showToast(`请在微信搜索公众号「${officialAccount}」`);
  }
});

// Reveal on Scroll
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.1 },
);
document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

// Scroll Nav Highlight
const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.nav-link[data-nav]'));
const trackedSections = navLinks
  .map((a) => document.getElementById(a.dataset.nav || ''))
  .filter((s): s is HTMLElement => Boolean(s));

const sectionObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        navLinks.forEach((link) => {
          link.classList.toggle('nav-active', link.dataset.nav === entry.target.id);
        });
      }
    });
  },
  { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
);
trackedSections.forEach((sec) => sectionObserver.observe(sec));

// Hydrate live subjects, materials & support config (non-blocking progressive enhancement)
async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${API_BASE}${path}`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as { code: number; data: T };
    return body.code === 0 ? body.data : null;
  } catch {
    return null;
  }
}

async function hydrateLiveData() {
  const [subjects, pinnedRes, normalRes, support] = await Promise.all([
    fetchJson<SubjectItem[]>('/api/v1/subjects'),
    fetchJson<{ list: MaterialItem[]; total: number }>('/api/v1/materials?isTop=1&page=1&pageSize=2'),
    fetchJson<{ list: MaterialItem[]; total: number }>('/api/v1/materials?isTop=0&page=1&pageSize=3'),
    fetchJson<{ officialAccount?: string }>('/api/v1/support'),
  ]);

  if (support?.officialAccount) {
    officialAccount = support.officialAccount;
    if (officialNameText) officialNameText.textContent = officialAccount;
  }

  // Update Hero metrics
  const totalCount = (pinnedRes?.total ?? 0) + (normalRes?.total ?? 0);
  const statMaterials = document.getElementById('statTotalMaterials');
  if (statMaterials && totalCount > 0) {
    statMaterials.textContent = `${totalCount}+`;
  }

  if (subjects && subjects.length > 0) {
    const statSubjects = document.getElementById('statTotalSubjects');
    if (statSubjects) statSubjects.textContent = `${subjects.length} 大类`;

    // Preview subject pills
    const previewSubjects = document.getElementById('previewSubjects');
    if (previewSubjects) {
      previewSubjects.innerHTML = [
        `<a href="${STUDY_URL}/" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-bold shrink-0">全部</a>`,
        ...subjects.slice(0, 5).map(
          (s) =>
            `<a href="${STUDY_URL}/?subjectId=${s.id}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-full bg-[#F1F5FA] hover:bg-[#E2ECFA] text-[#334155] text-[11px] font-bold shrink-0 transition">${escapeHtml(s.name)}</a>`,
        ),
      ].join('');
    }

    // Subject explorer grid
    const subjectGrid = document.getElementById('subjectGrid');
    if (subjectGrid) {
      subjectGrid.innerHTML = subjects
        .map((s) => {
          const accent = getAccent(s.id);
          const glyph = getGlyph(s.name);
          return `
            <a href="${STUDY_URL}/?subjectId=${s.id}" target="_blank" rel="noopener noreferrer" class="subject-portal-card group">
              <span class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0" style="background:${accent.soft};color:${accent.text};">${escapeHtml(glyph)}</span>
              <div class="min-w-0 flex-1">
                <div class="text-[13px] sm:text-sm font-extrabold text-[#0B1324] group-hover:text-[#2563EB] truncate">${escapeHtml(s.name)}</div>
                <div class="text-[11px] sm:text-xs text-[#64748B] mt-0.5 whitespace-nowrap">直达资料 ›</div>
              </div>
            </a>
          `;
        })
        .join('');
    }
  }

  // Hydrate pinned spotlight preview
  const previewPinned = document.getElementById('previewPinned');
  if (previewPinned && pinnedRes?.list?.length) {
    previewPinned.innerHTML = pinnedRes.list
      .slice(0, 2)
      .map((item) => {
        const accent = getAccent(item.subjectId);
        const pans = [item.hasBaidu ? '度' : '', item.hasQuark ? '夸' : ''].filter(Boolean).join(' · ');
        return `
          <a href="${STUDY_URL}/material/${item.id}" target="_blank" rel="noopener noreferrer" class="relative rounded-xl p-3 bg-gradient-to-br from-white to-[#F5F9FF] border border-[#2563EB]/20 overflow-hidden group hover:border-[#2563EB]/45 transition">
            <span class="absolute inset-x-0 top-0 h-[2.5px]" style="background:${accent.bar};"></span>
            <div class="flex items-center justify-between gap-1 mb-1.5">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-bold truncate" style="background:${accent.soft};color:${accent.text};">置顶${item.subjectName ? ` · ${escapeHtml(item.subjectName)}` : ''}</span>
              ${pans ? `<span class="text-[10px] font-semibold text-[#64748B] shrink-0">${pans}</span>` : ''}
            </div>
            <div class="text-xs font-extrabold text-[#0B1324] group-hover:text-[#2563EB] truncate">${escapeHtml(item.title)}</div>
            <div class="flex items-center justify-between mt-2 text-[10px]">
              <span class="text-[#64748B] truncate">${escapeHtml(item.categoryName || '持续更新中')}</span>
              <span class="font-bold text-[#2563EB] shrink-0">领取 ›</span>
            </div>
          </a>
        `;
      })
      .join('');
  }

  // Hydrate live material rows preview
  const previewFeed = document.getElementById('previewFeed');
  if (previewFeed && normalRes?.list?.length) {
    previewFeed.innerHTML = normalRes.list
      .slice(0, 3)
      .map((item) => {
        const accent = getAccent(item.subjectId);
        const glyph = getGlyph(item.subjectName, item.title);
        return `
          <a href="${STUDY_URL}/material/${item.id}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-[#0B1324]/[0.07] hover:border-[#2563EB]/30 transition group">
            <div class="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0" style="background:${accent.soft};color:${accent.text};">${escapeHtml(glyph)}</div>
            <div class="flex-1 min-w-0">
              <div class="text-xs font-bold text-[#0B1324] group-hover:text-[#2563EB] truncate">${escapeHtml(item.title)}</div>
              <div class="flex items-center gap-1.5 mt-1 overflow-hidden">
                ${item.subjectName ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0" style="background:${accent.soft};color:${accent.text};">${escapeHtml(item.subjectName)}</span>` : ''}
                ${item.categoryName ? `<span class="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#334155] text-[10px] font-semibold truncate">${escapeHtml(item.categoryName)}</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${item.hasBaidu ? `<span class="px-1.5 h-5 rounded border border-[#0B1324]/[0.09] bg-[#FAFBFD] text-[#64748B] inline-flex items-center gap-1 text-[10px] font-semibold"><i class="w-1.5 h-1.5 rounded-full bg-[#2563EB]/75"></i>度</span>` : ''}
              ${item.hasQuark ? `<span class="px-1.5 h-5 rounded border border-[#0B1324]/[0.09] bg-[#FAFBFD] text-[#64748B] inline-flex items-center gap-1 text-[10px] font-semibold"><i class="w-1.5 h-1.5 rounded-full bg-[#4F46E5]/75"></i>夸</span>` : ''}
            </div>
          </a>
        `;
      })
      .join('');
  }
}

void hydrateLiveData();
