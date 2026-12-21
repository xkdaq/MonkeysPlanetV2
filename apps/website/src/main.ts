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
  { soft: '#FAF1F3', border: '#F2DCE2', text: '#9F3A54' }, // 豆沙绯（政治）
  { soft: '#EFF5FF', border: '#D7E6FF', text: '#1E4ED8' }, // 雾钴蓝（数学）
  { soft: '#F3F1FC', border: '#E2DCF7', text: '#5B4B9E' }, // 雾丁香（英语）
  { soft: '#FAF5EB', border: '#EFE3CA', text: '#8E5B24' }, // 暖杏茶（教育学）
  { soft: '#EEF7F4', border: '#D3EBE3', text: '#236B58' }, // 鼠尾草（专业二）
  { soft: '#EEF6FA', border: '#D4E8F2', text: '#24637D' }, // 烟岚蓝（其他考研）
  { soft: '#F3F5F8', border: '#E3E8EF', text: '#526071' }, // 石板灰（非考研）
];

function getAccent(seed?: number | null, subjectName?: string | null) {
  const s = (subjectName || '').trim();
  if (s.includes('政治')) return ACCENTS[0]!;
  if (s.includes('数学')) return ACCENTS[1]!;
  if (s.includes('英语')) return ACCENTS[2]!;
  if (s.includes('教育')) return ACCENTS[3]!;
  if (s.includes('专业')) return ACCENTS[4]!;
  if (s.includes('非考研')) return ACCENTS[6]!;
  if (s.includes('其他')) return ACCENTS[5]!;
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
  const [subjects, pinnedRes, normalRes, support, notices] = await Promise.all([
    fetchJson<SubjectItem[]>('/api/v1/subjects'),
    fetchJson<{ list: MaterialItem[]; total: number }>('/api/v1/materials?isTop=1&page=1&pageSize=2'),
    fetchJson<{ list: MaterialItem[]; total: number }>('/api/v1/materials?isTop=0&page=1&pageSize=3'),
    fetchJson<{ officialAccount?: string }>('/api/v1/support'),
    fetchJson<Array<{ id: number; content: string }>>('/api/v1/notices'),
  ]);

  if (notices && notices.length > 0) {
    const noticeText = document.getElementById('previewNoticeText');
    const noticeCount = document.getElementById('previewNoticeCount');
    if (noticeText) noticeText.textContent = notices[0]!.content;
    if (noticeCount) noticeCount.textContent = notices.length > 1 ? `1/${notices.length}` : '';
  }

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

    // Preview underline subject tabs
    const previewSubjects = document.getElementById('previewSubjects');
    if (previewSubjects) {
      previewSubjects.innerHTML = [
        `<a href="${STUDY_URL}/" target="_blank" rel="noopener noreferrer" class="relative py-2 text-[11.5px] font-bold text-[#2563EB] shrink-0"><span>全部</span><span class="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[2px] rounded-full bg-[#2563EB]"></span></a>`,
        ...subjects.slice(0, 5).map(
          (s) =>
            `<a href="${STUDY_URL}/?subjectId=${s.id}" target="_blank" rel="noopener noreferrer" class="py-2 text-[11.5px] font-medium text-[#64748B] hover:text-[#0F172A] shrink-0 transition">${escapeHtml(s.name)}</a>`,
        ),
      ].join('');
    }

    // Subject explorer grid
    const subjectGrid = document.getElementById('subjectGrid');
    if (subjectGrid) {
      subjectGrid.innerHTML = subjects
        .map((s) => {
          const accent = getAccent(s.id, s.name);
          const glyph = getGlyph(s.name);
          return `
            <a href="${STUDY_URL}/?subjectId=${s.id}" target="_blank" rel="noopener noreferrer" class="subject-portal-card group">
              <span class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center font-bold text-sm shrink-0" style="background:${accent.soft};border-color:${accent.border};color:${accent.text};">${escapeHtml(glyph)}</span>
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

  // Hydrate compact 2-row pinned spotlight preview
  const previewPinned = document.getElementById('previewPinned');
  if (previewPinned && pinnedRes?.list?.length) {
    previewPinned.innerHTML = pinnedRes.list
      .slice(0, 2)
      .map((item) => {
        const accent = getAccent(item.subjectId, item.subjectName);
        return `
          <a href="${STUDY_URL}/material/${item.id}" target="_blank" rel="noopener noreferrer" class="rounded-xl px-3 py-2.5 bg-gradient-to-br from-[#F0F6FF] to-[#F9FBFF] border border-[#2563EB]/16 hover:border-[#2563EB]/35 transition flex flex-col gap-1.5 group">
            <div class="flex items-center justify-between gap-1">
              <span class="px-1.5 py-0.5 rounded border text-[10px] font-semibold truncate" style="background:${accent.soft};border-color:${accent.border};color:${accent.text};">${escapeHtml(item.subjectName || '精选推荐')}</span>
              <div class="flex items-center gap-1 shrink-0">
                ${item.hasBaidu ? `<span class="w-4 h-4 rounded border border-[#D7E6FF] bg-[#EFF5FF] text-[#2563EB] inline-flex items-center justify-center text-[9.5px] font-semibold">度</span>` : ''}
                ${item.hasQuark ? `<span class="w-4 h-4 rounded border border-[#E2DCF7] bg-[#F3F1FC] text-[#5B4B9E] inline-flex items-center justify-center text-[9.5px] font-semibold">夸</span>` : ''}
              </div>
            </div>
            <div class="flex items-center justify-between gap-1">
              <div class="text-[11.5px] font-bold text-[#0F172A] group-hover:text-[#2563EB] truncate">${escapeHtml(item.title)}</div>
              <span class="text-[#2563EB] text-xs font-semibold shrink-0">›</span>
            </div>
          </a>
        `;
      })
      .join('');
  }

  // Hydrate live material rows preview (no monogram boxes + Morandi tags)
  const previewFeed = document.getElementById('previewFeed');
  if (previewFeed && normalRes?.list?.length) {
    previewFeed.innerHTML = normalRes.list
      .slice(0, 3)
      .map((item) => {
        const accent = getAccent(item.subjectId, item.subjectName);
        return `
          <a href="${STUDY_URL}/material/${item.id}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-[#F8FAFD] transition group">
            <div class="flex-1 min-w-0">
              <div class="text-xs font-semibold text-[#0F172A] group-hover:text-[#2563EB] truncate">${escapeHtml(item.title)}</div>
              <div class="flex items-center gap-1.5 mt-1 overflow-hidden">
                ${item.subjectName ? `<span class="px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0" style="background:${accent.soft};border-color:${accent.border};color:${accent.text};">${escapeHtml(item.subjectName)}</span>` : ''}
                ${item.categoryName ? `<span class="px-1.5 py-0.5 rounded border border-[#E5EBF2] bg-[#F8FAFC] text-[#526071] text-[10px] font-medium truncate">${escapeHtml(item.categoryName)}</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${item.hasBaidu ? `<span class="w-4.5 h-4.5 rounded border border-[#D7E6FF] bg-[#EFF5FF] text-[#2563EB] inline-flex items-center justify-center text-[10px] font-semibold">度</span>` : ''}
              ${item.hasQuark ? `<span class="w-4.5 h-4.5 rounded border border-[#E2DCF7] bg-[#F3F1FC] text-[#5B4B9E] inline-flex items-center justify-center text-[10px] font-semibold">夸</span>` : ''}
              <span class="text-[#CBD5E1] text-xs ml-0.5">›</span>
            </div>
          </a>
        `;
      })
      .join('');
  }
}

void hydrateLiveData();
