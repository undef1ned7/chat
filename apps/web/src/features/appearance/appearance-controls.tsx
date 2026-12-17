import { useTranslation } from 'react-i18next';
import { useAppearance, type Theme } from './model';
export function AppearanceControls() {
  const { t, i18n } = useTranslation();
  const theme = useAppearance((state) => state.theme);
  const setTheme = useAppearance((state) => state.setTheme);
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        <span>{t('language')}</span>
        <select
          className="control"
          value={i18n.resolvedLanguage ?? 'ru'}
          onChange={(event) => void i18n.changeLanguage(event.target.value)}
        >
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="flex items-center gap-2">
        <span>{t('theme')}</span>
        <select
          className="control"
          value={theme}
          onChange={(event) => setTheme(event.target.value as Theme)}
        >
          <option value="system">{t('system')}</option>
          <option value="light">{t('light')}</option>
          <option value="dark">{t('dark')}</option>
        </select>
      </label>
    </div>
  );
}
