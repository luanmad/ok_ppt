import { ref } from 'vue';

export type ThemeKey = 'navy' | 'apple' | 'red' | 'ink' | 'gold' | 'teal';

export const THEME_OPTIONS: Array<{ key: ThemeKey; name: string; desc: string; colors: [string, string] }> = [
  { key: 'navy', name: '深海蓝', desc: '沉稳专业', colors: ['#0b5fc9', '#001645'] },
  { key: 'apple', name: '苹果绿', desc: '清新生长', colors: ['#37c273', '#0a4d2c'] },
  { key: 'red', name: '中国红', desc: '热烈赛事', colors: ['#db3a3f', '#6a0d12'] },
  { key: 'ink', name: '藏青蓝', desc: '克制学术', colors: ['#2b5a8f', '#08182e'] },
  { key: 'gold', name: '墨黑鎏金', desc: '黑金质感', colors: ['#c9a227', '#0e0c09'] },
  { key: 'teal', name: '青碧玉', desc: '东方青绿', colors: ['#16a394', '#063b36'] },
];

const KEY = 'okppt-theme';
const ALLOWED = new Set(THEME_OPTIONS.map((t) => t.key));
export const currentTheme = ref<ThemeKey>('navy');

function isTheme(v: string | null | undefined): v is ThemeKey {
  return !!v && ALLOWED.has(v as ThemeKey);
}

/** 应用主题：本地手动选择优先，否则跟随后台默认 */
export function applyTheme(serverDefault?: string | null) {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  const target = isTheme(stored) ? stored : isTheme(serverDefault) ? serverDefault : 'navy';
  currentTheme.value = target;
  document.documentElement.dataset.theme = target;
}

/** 访客手动选择（persist=true 写入本地，null 表示恢复跟随后台） */
export function chooseTheme(key: ThemeKey | null, serverDefault?: string | null) {
  if (key) localStorage.setItem(KEY, key);
  else localStorage.removeItem(KEY);
  applyTheme(serverDefault);
}

/** 后台设置页即时预览（不写入访客本地偏好） */
export function previewTheme(key: ThemeKey) {
  currentTheme.value = key;
  document.documentElement.dataset.theme = key;
}

export function hasLocalOverride() {
  return isTheme(localStorage.getItem(KEY));
}
