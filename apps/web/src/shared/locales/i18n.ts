import { authEnglish, authRussian } from './auth';
import { readPreference, savePreference } from '@/shared/lib/preferences';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
const resources = {
  en: {
    translation: {
      auth: authEnglish,
      skip: 'Skip to content',
      language: 'Language',
      theme: 'Theme',
      light: 'Light',
      dark: 'Dark',
      system: 'System',
      eyebrow: 'A space for your conversations',
      title: 'Stay close. Keep the conversation going.',
      description:
        'Create your account, verify your email and manage your sessions. Messaging is coming in a later sprint.',
      foundation: 'The foundation is ready to grow.',
      detail: 'A focused start for private conversations, built with care.',
      home: 'Home',
      notFound: 'Page not found',
      notFoundDetail: 'This address does not lead to a page.',
      back: 'Back to home',
      error: 'Something went wrong',
      errorDetail: 'Reload the page to try again.',
      reload: 'Reload page',
    },
  },
  ru: {
    translation: {
      auth: authRussian,
      skip: 'Перейти к содержимому',
      language: 'Язык',
      theme: 'Тема',
      light: 'Светлая',
      dark: 'Тёмная',
      system: 'Системная',
      eyebrow: 'Место для ваших разговоров',
      title: 'Будьте ближе. Продолжайте общение.',
      description:
        'Создайте аккаунт, подтвердите email и управляйте сессиями. Переписка появится на следующем этапе.',
      foundation: 'Основа для будущего общения.',
      detail: 'Первый шаг к личной переписке, созданной с вниманием к деталям.',
      home: 'Главная',
      notFound: 'Страница не найдена',
      notFoundDetail: 'По этому адресу пока нет страницы.',
      back: 'На главную',
      error: 'Что-то пошло не так',
      errorDetail: 'Перезагрузите страницу, чтобы попробовать снова.',
      reload: 'Перезагрузить страницу',
    },
  },
};
void i18n.use(initReactI18next).init({
  resources,
  lng: readPreference('relay.language', ['ru', 'en'], 'ru'),
  fallbackLng: 'en',
  supportedLngs: ['ru', 'en'],
  interpolation: { escapeValue: false },
  initAsync: false,
});
export { i18n };

i18n.on('languageChanged', (language) => {
  if (language === 'ru' || language === 'en') savePreference('relay.language', language);
});
