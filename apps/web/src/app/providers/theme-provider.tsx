import { useEffect, type PropsWithChildren } from 'react';
import { useAppearance } from '@/features/appearance';
export function ThemeProvider({ children }: PropsWithChildren) {
  const theme = useAppearance((state) => state.theme);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.classList.toggle(
        'dark',
        theme === 'dark' || (theme === 'system' && media.matches),
      );
      document.documentElement.style.colorScheme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  return children;
}
