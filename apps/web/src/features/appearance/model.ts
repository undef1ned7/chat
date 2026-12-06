import { create } from 'zustand';
export type Theme = 'light' | 'dark' | 'system';
export const useAppearance = create<{ theme: Theme; setTheme: (theme: Theme) => void }>((set) => ({
  theme: 'system',
  setTheme: (theme) => set({ theme }),
}));
