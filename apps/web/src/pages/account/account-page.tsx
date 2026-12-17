import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiResponseSchema,
  sessionSchema,
  ownUserSchema,
  successSchema,
  usernameSchema,
  displayNameSchema,
  settingsSchema,
  type OwnUser,
} from '@relay/contracts';
import { useViewer, viewerKey } from '@/entities/viewer';
import { useAuthActions, PasswordForm } from '@/features/authentication';
import { AppearanceControls } from '@/features/appearance';
import { ApiError, requestJson, clearSession } from '@/shared/api';
import { Button, FormField } from '@/shared/ui';
const profileFormSchema = z.object({
  username: usernameSchema,
  displayName: displayNameSchema,
  bio: z.string().max(200),
  settings: settingsSchema,
});
function ErrorMessage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return error ? (
    <p role="alert" className="text-sm">
      {t(`auth.errors.${error instanceof ApiError ? error.code : 'DEFAULT'}`, {
        defaultValue: t('auth.errors.DEFAULT'),
      })}
    </p>
  ) : null;
}
function AccountFrame({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation(),
    viewer = useViewer(),
    actions = useAuthActions();
  const logout = useMutation({ mutationFn: () => actions.logout() });
  const resend = useMutation({
    mutationFn: () =>
      requestJson('/auth/resend-verification', apiResponseSchema(successSchema), {
        method: 'POST',
      }),
  });
  return (
    <div className="mx-auto min-h-dvh max-w-4xl px-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-5">
        <Link to="/" className="font-semibold text-primary">
          Relay Chat
        </Link>
        <AppearanceControls />
      </header>
      <nav
        aria-label={t('auth.account')}
        className="flex flex-wrap gap-5 py-5 text-sm text-primary"
      >
        <Link to="/app/settings/profile">{t('auth.profile')}</Link>
        <Link to="/app/settings/security">{t('auth.security')}</Link>
        <button disabled={logout.isPending} onClick={() => logout.mutate()}>
          {t('auth.logout')}
        </button>
      </nav>
      <ErrorMessage error={logout.error} />
      <main id="main" className="pb-12">
        <h1 className="mb-6 text-3xl font-semibold">{title}</h1>
        {viewer.data && !viewer.data.emailVerified && (
          <aside className="mb-6 space-y-3 rounded-xl border border-border bg-muted p-5">
            <p>{t('auth.unverified')}</p>
            <Button variant="outline" onClick={() => resend.mutate()} disabled={resend.isPending}>
              {t('auth.resend')}
            </Button>
            <ErrorMessage error={resend.error} />
            {resend.isSuccess && <p role="status">{t('auth.verificationSent')}</p>}
          </aside>
        )}
        {children}
      </main>
    </div>
  );
}
function ProfileForm({ user }: { user: OwnUser }) {
  const { t, i18n } = useTranslation(),
    cache = useQueryClient();
  const form = useForm<z.infer<typeof profileFormSchema>>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      username: user.username,
      displayName: user.displayName,
      bio: user.bio ?? '',
      settings: user.settings,
    },
  });
  const mutation = useMutation({
    mutationFn: async (value: z.infer<typeof profileFormSchema>) =>
      (
        await requestJson('/users/me', apiResponseSchema(ownUserSchema), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(value),
        })
      ).data,
    onSuccess: async (value) => {
      cache.setQueryData(viewerKey, value);
      await i18n.changeLanguage(value.settings.language);
    },
  });
  return (
    <form
      className="max-w-xl space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-8"
      onSubmit={form.handleSubmit((value) => mutation.mutate(value))}
    >
      <p className="break-all text-muted-foreground">{user.email}</p>
      <FormField
        label={t('auth.displayName')}
        autoComplete="name"
        error={!!form.formState.errors.displayName}
        {...form.register('displayName')}
      />
      <FormField
        label={t('auth.username')}
        autoComplete="username"
        error={!!form.formState.errors.username}
        {...form.register('username')}
      />
      <FormField
        label={t('auth.bio')}
        maxLength={200}
        error={!!form.formState.errors.bio}
        {...form.register('bio')}
      />
      <label className="block space-y-2">
        <span>{t('language')}</span>
        <select
          className="block min-h-11 w-full rounded-lg border border-border bg-background px-3"
          {...form.register('settings.language')}
        >
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="block space-y-2">
        <span>{t('theme')}</span>
        <select
          className="block min-h-11 w-full rounded-lg border border-border bg-background px-3"
          {...form.register('settings.theme')}
        >
          <option value="system">{t('system')}</option>
          <option value="light">{t('light')}</option>
          <option value="dark">{t('dark')}</option>
        </select>
      </label>
      <ErrorMessage error={mutation.error} />
      {mutation.isSuccess && <p role="status">{t('auth.saved')}</p>}
      <Button type="submit" disabled={mutation.isPending || !user.emailVerified}>
        {t(mutation.isPending ? 'auth.working' : 'auth.save')}
      </Button>
    </form>
  );
}
export function ProfilePage() {
  const { t } = useTranslation(),
    viewer = useViewer();
  return (
    <AccountFrame title={t('auth.profile')}>
      {viewer.data && <ProfileForm user={viewer.data} />}
    </AccountFrame>
  );
}
export function SecurityPage() {
  const { t, i18n } = useTranslation(),
    cache = useQueryClient(),
    viewer = useViewer(),
    actions = useAuthActions();
  const [confirm, setConfirm] = useState<string | null>(null);
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async ({ signal }) =>
      (await requestJson('/sessions', apiResponseSchema(z.array(sessionSchema)), { signal })).data,
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      if (id === 'all') return actions.logout(true);
      await requestJson(`/sessions/${id}`, apiResponseSchema(successSchema), { method: 'DELETE' });
      if (sessions.data?.find((s) => s.id === id)?.current) clearSession();
    },
    onSuccess: async () => {
      setConfirm(null);
      await cache.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  return (
    <AccountFrame title={t('auth.security')}>
      <div className="grid gap-8 md:grid-cols-2">
        <section className="space-y-5 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl font-semibold">{t('auth.sessions')}</h2>
          {sessions.isPending && <p role="status">{t('auth.loading')}</p>}
          <ErrorMessage error={sessions.error} />
          {sessions.isError && (
            <Button onClick={() => void sessions.refetch()}>{t('auth.retry')}</Button>
          )}
          {sessions.data?.length === 0 && <p>{t('auth.noSessions')}</p>}
          <ul className="space-y-4">
            {sessions.data?.map((session) => (
              <li key={session.id} className="space-y-2 rounded-xl bg-muted p-4 text-sm">
                <p className="break-words font-medium">
                  {session.current ? t('auth.currentSession') : t('auth.session')}
                </p>
                <p className="break-all text-muted-foreground">
                  {session.userAgent ?? t('auth.unknownDevice')}
                </p>
                <p>{session.ipAddress}</p>
                <p>
                  {t('auth.expires')}: {new Date(session.expiresAt).toLocaleString(i18n.language)}
                </p>
                <Button
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => setConfirm(session.id)}
                >
                  {t('auth.revoke')}
                </Button>
              </li>
            ))}
          </ul>
          <Button variant="outline" onClick={() => setConfirm('all')} disabled={revoke.isPending}>
            {t('auth.logoutAll')}
          </Button>
          {confirm && (
            <div
              role="group"
              aria-label={t('auth.confirmRevoke')}
              className="space-y-3 rounded-xl border border-border p-4"
            >
              <p>{t('auth.confirmRevoke')}</p>
              <div className="flex gap-3">
                <Button onClick={() => revoke.mutate(confirm)} disabled={revoke.isPending}>
                  {t('auth.confirm')}
                </Button>
                <Button variant="outline" onClick={() => setConfirm(null)}>
                  {t('auth.cancel')}
                </Button>
              </div>
            </div>
          )}
          <ErrorMessage error={revoke.error} />
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          {viewer.data?.emailVerified ? <PasswordForm /> : <p>{t('auth.unverified')}</p>}
        </section>
      </div>
    </AccountFrame>
  );
}
