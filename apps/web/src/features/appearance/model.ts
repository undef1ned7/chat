import { readPreference, savePreference } from '@/shared/lib/preferences';
import { create } from 'zustand';
export type Theme = 'light' | 'dark' | 'system';
export const useAppearance = create<{ theme: Theme; setTheme: (theme: Theme) => void }>((set) => ({
  theme: readPreference('relay.theme', ['light', 'dark', 'system'], 'system'),
  setTheme: (theme) => {
    savePreference('relay.theme', theme);
    set({ theme });
  },
}));
