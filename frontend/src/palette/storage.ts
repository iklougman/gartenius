// ============================================================================
// Persistence — simplest implementation first: per-user localStorage. Only
// CUSTOM palettes + the active id are stored; Default is computed. The async
// surface is kept trivial so this can later be swapped for a backend without
// touching the store.
// ============================================================================

import type { Palette } from './types';

const customKey = (userId: string) => `gartenius.palettes.${userId}`;
const activeKey = (userId: string) => `gartenius.activePalette.${userId}`;

export function loadCustom(userId: string): Palette[] {
  try {
    const raw = localStorage.getItem(customKey(userId));
    const parsed = raw ? (JSON.parse(raw) as Palette[]) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => p && !p.isDefault) : [];
  } catch {
    return [];
  }
}

export function saveCustom(userId: string, palettes: Palette[]): void {
  try {
    localStorage.setItem(customKey(userId), JSON.stringify(palettes));
  } catch {
    /* storage unavailable (SSR / private mode) — non-fatal */
  }
}

export function loadActiveId(userId: string): string | null {
  try {
    return localStorage.getItem(activeKey(userId));
  } catch {
    return null;
  }
}

export function saveActiveId(userId: string, id: string): void {
  try {
    localStorage.setItem(activeKey(userId), id);
  } catch {
    /* non-fatal */
  }
}
