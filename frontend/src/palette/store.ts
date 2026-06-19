// ============================================================================
// Palette manager — a lightweight zustand store. Holds only custom palettes +
// the active id + edit flag; the Default palette is computed on demand. Every
// mutation persists to localStorage. Switching is a single state write, so the
// sidebar updates instantly with no reload.
// ============================================================================

import { create } from 'zustand';
import type { Palette, PaletteGroup, PaletteItems } from './types';
import { cloneItems, emptyItems } from './types';
import { DEFAULT_PALETTE_ID, buildDefaultPalette } from './catalog';
import { loadActiveId, loadCustom, saveActiveId, saveCustom } from './storage';

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(16).slice(2);

interface PaletteState {
  userId: string;
  custom: Palette[];
  activeId: string;
  editing: boolean;

  /** Load this user's palettes (call on login). */
  load: (userId: string) => void;
  setActive: (id: string) => void;
  setEditing: (editing: boolean) => void;

  /** Create a palette; copies `copyFromId`'s items when given (recommended). */
  createPalette: (name: string, copyFromId?: string) => string;
  renamePalette: (id: string, name: string) => void;
  deletePalette: (id: string) => void;

  // edit ops — act on the active palette (no-op when Default is active)
  addItem: (group: PaletteGroup, type: string) => void;
  removeItem: (group: PaletteGroup, type: string) => void;
  moveItem: (group: PaletteGroup, type: string, dir: -1 | 1) => void;
}

export const usePalettes = create<PaletteState>((set, get) => {
  const persist = () => {
    const s = get();
    saveCustom(s.userId, s.custom);
    saveActiveId(s.userId, s.activeId);
  };

  const resolve = (id: string): Palette =>
    id === DEFAULT_PALETTE_ID
      ? buildDefaultPalette()
      : get().custom.find((p) => p.id === id) ?? buildDefaultPalette();

  // Apply a transform to the active CUSTOM palette's items (Default is read-only).
  const editActive = (fn: (items: PaletteItems) => PaletteItems) => {
    const { activeId, custom } = get();
    if (activeId === DEFAULT_PALETTE_ID) return;
    set({
      custom: custom.map((p) =>
        p.id === activeId ? { ...p, items: fn(p.items), updatedAt: Date.now() } : p,
      ),
    });
    persist();
  };

  return {
    userId: 'local',
    custom: [],
    activeId: DEFAULT_PALETTE_ID,
    editing: false,

    load: (userId) => {
      const custom = loadCustom(userId);
      const saved = loadActiveId(userId);
      const activeId =
        saved && (saved === DEFAULT_PALETTE_ID || custom.some((p) => p.id === saved))
          ? saved
          : DEFAULT_PALETTE_ID;
      set({ userId, custom, activeId, editing: false });
    },

    setActive: (id) => {
      set({ activeId: id, editing: false });
      saveActiveId(get().userId, id);
    },

    setEditing: (editing) => set({ editing }),

    createPalette: (name, copyFromId) => {
      const now = Date.now();
      const items = copyFromId ? cloneItems(resolve(copyFromId).items) : emptyItems();
      const pal: Palette = {
        id: uuid(),
        name: name.trim() || 'Untitled palette',
        isDefault: false,
        items,
        createdAt: now,
        updatedAt: now,
      };
      set({ custom: [...get().custom, pal], activeId: pal.id, editing: true });
      persist();
      return pal.id;
    },

    renamePalette: (id, name) => {
      if (id === DEFAULT_PALETTE_ID) return;
      set({
        custom: get().custom.map((p) =>
          p.id === id ? { ...p, name: name.trim() || p.name, updatedAt: Date.now() } : p,
        ),
      });
      persist();
    },

    deletePalette: (id) => {
      if (id === DEFAULT_PALETTE_ID) return; // Default can never be deleted
      const custom = get().custom.filter((p) => p.id !== id);
      const activeId = get().activeId === id ? DEFAULT_PALETTE_ID : get().activeId;
      set({ custom, activeId, editing: false });
      persist();
    },

    addItem: (group, type) =>
      editActive((items) =>
        items[group].includes(type) ? items : { ...items, [group]: [...items[group], type] },
      ),

    removeItem: (group, type) =>
      editActive((items) => ({ ...items, [group]: items[group].filter((t) => t !== type) })),

    moveItem: (group, type, dir) =>
      editActive((items) => {
        const arr = [...items[group]];
        const i = arr.indexOf(type);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= arr.length) return items;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        return { ...items, [group]: arr };
      }),
  };
});
