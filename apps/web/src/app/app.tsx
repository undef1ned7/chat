import { i18n as applicationI18n } from '@/shared/locales/i18n';
import { useViewer, viewerKey } from '@/entities/viewer';
import { onSessionCleared } from '@/shared/api';
import { getSessionIdentity } from '@/shared/api/session-identity';
import { useAppearance } from '@/features/appearance';
import { lazy, Suspense, useEffect, useLayoutEffect, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HomePage } from '@/pages/home';
import { NotFoundPage } from '@/pages/not-found';
import { ErrorBoundary } from './providers/error-boundary';
import { ThemeProvider } from './providers/theme-provider';
const AuthPage = lazy(() =>
  import('@/pages/auth').then((module) => ({ default: module.AuthPage })),
);
const VerifyEmailPage = lazy(() =>
  import('@/pages/auth').then((module) => ({ default: module.VerifyEmailPage })),
);
const ProfilePage = lazy(() =>
  import('@/pages/account').then((module) => ({ default: module.ProfilePage })),
);
const SecurityPage = lazy(() =>
  import('@/pages/account').then((module) => ({ default: module.SecurityPage })),
);
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
});
function SessionLifecycle() {
  const cache = useQueryClient(),
    viewer = useViewer();
  const setTheme = useAppearance((state) => state.setTheme);
  useEffect(
    () =>
      onSessionCleared(() => {
        void cache.cancelQueries();
        cache.removeQueries({ predicate: (query) => query.queryKey[0] !== viewerKey[0] });
        cache.setQueryData(viewerKey, null);
      }),
    [cache],
  );
  useEffect(() => {
    const identity = getSessionIdentity();
    if (!identity) return;
    const currentSessionId = identity.sessionId;
    const currentGeneration = identity.generation;
    const unwatch = cache.getQueryCache().subscribe((event) => {
      if (event?.query?.queryKey[0] === viewerKey[0]) {
        const newIdentity = getSessionIdentity();
        if (
          !newIdentity ||
          newIdentity.sessionId !== currentSessionId ||
          newIdentity.generation !== currentGeneration
        ) {
          void cache.cancelQueries();
          cache.removeQueries({ predicate: (query) => query.queryKey[0] !== viewerKey[0] });
          cache.setQueryData(viewerKey, null);
        }
      }
    });
    return () => unwatch();
  }, [cache]);
  const savedTheme = viewer.data?.settings.theme;
  const savedLanguage = viewer.data?.settings.language;
  useLayoutEffect(() => {
    if (savedTheme) setTheme(savedTheme);
  }, [savedTheme, setTheme]);
  useLayoutEffect(() => {
    if (savedLanguage) void applicationI18n.changeLanguage(savedLanguage);
  }, [savedLanguage]);
  return null;
}
function AccessBoundary({ guest = false, children }: { guest?: boolean; children: ReactNode }) {
  const viewer = useViewer(),
    { t } = useTranslation();
  if (viewer.isPending)
    return (
      <main className="p-8" role="status">
        {t('auth.loading')}
      </main>
    );
  if (viewer.isError)
    return (
      <main className="space-y-5 p-8">
        <p role="alert">{t('auth.errors.DEFAULT')}</p>
        <button onClick={() => void viewer.refetch()}>{t('auth.retry')}</button>
      </main>
    );
  if (guest && viewer.data) return <Navigate to="/app/settings/profile" replace />;
  if (!guest && !viewer.data) return <Navigate to="/auth/login" replace />;
  return children;
}
export function App() {
  const { i18n } = useTranslation();
  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage ?? 'ru';
  }, [i18n.resolvedLanguage]);
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <SessionLifecycle />
          <BrowserRouter>
            <Suspense
              fallback={
                <p className="p-8" role="status">
                  {i18n.t('auth.loading')}
                </p>
              }
            >
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route
                  path="/auth/login"
                  element={
                    <AccessBoundary guest>
                      <AuthPage kind="login" />
                    </AccessBoundary>
                  }
                />
                <Route
                  path="/auth/register"
                  element={
                    <AccessBoundary guest>
                      <AuthPage kind="register" />
                    </AccessBoundary>
                  }
                />
                <Route
                  path="/auth/forgot-password"
                  element={
                    <AccessBoundary guest>
                      <AuthPage kind="forgot" />
                    </AccessBoundary>
                  }
                />
                <Route path="/auth/reset-password" element={<AuthPage kind="reset" />} />
                <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
                <Route path="/app" element={<Navigate to="/app/settings/profile" replace />} />
                <Route
                  path="/app/settings"
                  element={<Navigate to="/app/settings/profile" replace />}
                />
                <Route
                  path="/app/settings/profile"
                  element={
                    <AccessBoundary>
                      <ProfilePage />
                    </AccessBoundary>
                  }
                />
                <Route
                  path="/app/settings/security"
                  element={
                    <AccessBoundary>
                      <SecurityPage />
                    </AccessBoundary>
                  }
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
