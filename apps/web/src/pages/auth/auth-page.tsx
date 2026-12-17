import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiResponseSchema, successSchema } from '@relay/contracts';
import { LoginForm, RegisterForm, ForgotForm, ResetForm } from '@/features/authentication';
import { AppearanceControls } from '@/features/appearance';
import { ApiError, getCsrf, requestJson, refreshSession } from '@/shared/api';
import { Button } from '@/shared/ui';
function useLinkToken() {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '',
  );
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return token;
}
function Frame({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-5">
        <Link className="font-semibold text-primary" to="/">
          Relay Chat
        </Link>
        <AppearanceControls />
      </header>
      <main id="main" className="mx-auto w-full max-w-md py-10 sm:py-16">
        <Link to="/" className="text-sm text-muted-foreground">
          ← {t('home')}
        </Link>
        <h1 className="mt-5 mb-8 text-3xl font-semibold tracking-tight">{title}</h1>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
export function AuthPage({ kind }: { kind: 'login' | 'register' | 'forgot' | 'reset' }) {
  const { t } = useTranslation();
  const token = useLinkToken();
  return (
    <Frame title={t(`auth.${kind}`)}>
      {kind === 'login' ? (
        <LoginForm />
      ) : kind === 'register' ? (
        <RegisterForm />
      ) : kind === 'forgot' ? (
        <ForgotForm />
      ) : (
        <ResetForm token={token} />
      )}
    </Frame>
  );
}
export function VerifyEmailPage() {
  const { t } = useTranslation(),
    cache = useQueryClient();
  const token = useLinkToken();
  const mutation = useMutation({
    mutationFn: async () => {
      const csrf = await getCsrf();
      return requestJson('/auth/verify-email', apiResponseSchema(successSchema), {
        method: 'POST',
        authenticated: false,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ token }),
      });
    },
    onSuccess: async () => {
      try {
        await refreshSession();
        await cache.invalidateQueries();
      } catch {
        /* A guest can confirm before their first login. */
      }
    },
  });
  return (
    <Frame title={t('auth.verify')}>
      <div className="space-y-5">
        <p>{t('auth.verifyDetail')}</p>
        {!mutation.isSuccess && (
          <Button disabled={!token || mutation.isPending} onClick={() => mutation.mutate()}>
            {t(mutation.isPending ? 'auth.working' : 'auth.verify')}
          </Button>
        )}
        {!token && <p role="alert">{t('auth.errors.TOKEN_INVALID')}</p>}
        {mutation.error && (
          <p role="alert">
            {t(
              `auth.errors.${mutation.error instanceof ApiError ? mutation.error.code : 'DEFAULT'}`,
              { defaultValue: t('auth.errors.DEFAULT') },
            )}
          </p>
        )}
        {mutation.isSuccess && <p role="status">{t('auth.verified')}</p>}
        <Link className="block text-primary" to="/app/settings/profile">
          {t('auth.profile')}
        </Link>
        <Link className="block text-primary" to="/auth/login">
          {t('auth.login')}
        </Link>
      </div>
    </Frame>
  );
}
