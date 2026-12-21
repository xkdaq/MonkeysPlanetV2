/**
 * 猴哥星球 V2 设计令牌 —— 定稿「克莱因极简 · Swiss Cobalt & Planet Orbit」
 * 统一 管理后台 / 微信 H5 / 微信小程序 三端视觉语言
 */
export const DESIGN_TOKENS = {
  brand: {
    navy950: '#0B1324',
    navy900: '#0F172A',
    navy800: '#1E293B',
    cobalt500: '#2563EB',
    cobalt600: '#1D4ED8',
    cobalt400: '#3B82F6',
    cobalt50: '#EFF6FF',
    sky500: '#0EA5E9',
    sky400: '#38BDF8',
    sky50: '#E0F2FE',
  },
  surface: {
    canvas: '#F5F8FC',
    subtle: '#EBF1FA',
    white: '#FFFFFF',
  },
  ink: {
    strong: '#0B1324',
    body: '#334155',
    muted: '#64748B',
    subtle: '#94A3B8',
  },
  semantic: {
    baidu: '#2563EB',
    baiduBg: '#EFF6FF',
    quark: '#4F46E5',
    quarkBg: '#EEF2FF',
    amber: '#D97706',
    amberBg: '#FFFBEB',
    success: '#10B981',
    successBg: '#ECFDF5',
    danger: '#DC2626',
    dangerBg: '#FEF2F2',
  },
  border: {
    subtle: 'rgba(11, 19, 36, 0.075)',
    default: 'rgba(11, 19, 36, 0.13)',
    strong: 'rgba(11, 19, 36, 0.22)',
  },
  radius: {
    sm: '10px',
    md: '14px',
    lg: '20px',
    xl: '26px',
    pill: '999px',
  },
} as const;

/** 星轨行星 Logo（深靛夜底 + 钴蓝行星 + 纯白星环 + 天青星芒） */
export const PLANET_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="mpNavy" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop stop-color="#0F172A"/><stop offset="1" stop-color="#1E293B"/></linearGradient><linearGradient id="mpOrb" x1="19" y1="19" x2="45" y2="45" gradientUnits="userSpaceOnUse"><stop stop-color="#3B82F6"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#mpNavy)"/><circle cx="32" cy="32" r="13.5" fill="url(#mpOrb)"/><ellipse cx="32" cy="32" rx="24" ry="8.5" transform="rotate(-24 32 32)" stroke="#FFFFFF" stroke-width="3.2"/><path d="M47 14.5L48.7 19L53.2 20.7L48.7 22.4L47 26.9L45.3 22.4L40.8 20.7L45.3 19L47 14.5Z" fill="#38BDF8"/></svg>`;
