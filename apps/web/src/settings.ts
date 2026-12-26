import type { Stage } from '@openheygen/contracts';

export interface Settings {
  /** Which provider runs each stage. Chosen by the user, never changed automatically. */
  sources: Partial<Record<Stage, string>>;
  resolution: '480p' | '720p';
  theme: 'system' | 'light' | 'dark';
}
const SETTINGS = 'ov.settings'; const KEYS = 'ov.keys.';
const defaults: Settings = { sources: { 'talking-photo': 'still-photo' }, resolution: '720p', theme: 'system' };

export function loadSettings(): Settings {
  try { const s = JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Partial<Settings>; return { ...defaults, ...s, sources: { ...defaults.sources, ...s.sources } }; } catch { return defaults; }
}
export function saveSettings(s: Settings): void { localStorage.setItem(SETTINGS, JSON.stringify(s)); }

/** Keys last until the tab closes unless the user asks to keep them on this device. */
export function loadCredentials(providerId: string): Record<string, string> {
  try { return JSON.parse(sessionStorage.getItem(KEYS + providerId) ?? localStorage.getItem(KEYS + providerId) ?? '{}') as Record<string, string>; } catch { return {}; }
}
export function saveCredentials(providerId: string, values: Record<string, string>, remember: boolean): void {
  sessionStorage.removeItem(KEYS + providerId); localStorage.removeItem(KEYS + providerId);
  if (Object.values(values).some(Boolean)) (remember ? localStorage : sessionStorage).setItem(KEYS + providerId, JSON.stringify(values));
}
export function isRemembered(providerId: string): boolean { return localStorage.getItem(KEYS + providerId) !== null; }
