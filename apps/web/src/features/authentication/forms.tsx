import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import {
  registerSchema,
  loginSchema,
  emailInputSchema,
  resetPasswordSchema,
  changePasswordSchema,
  apiResponseSchema,
  successSchema,
} from '@relay/contracts';
import { ApiError, requestJson, getCsrf, clearSession } from '@/shared/api';
import { Button, FormField } from '@/shared/ui';
import { useAuthActions } from './model';
const registerFormSchema = registerSchema
  .extend({ confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'] });
const resetFormSchema = resetPasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'] });
const passwordFormSchema = changePasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'] });
async function submitPublic(path: string, body: unknown) {
  const csrf = await getCsrf();
  return requestJson(path, apiResponseSchema(successSchema), {
    method: 'POST',
    authenticated: false,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body),
  });
}
function Feedback({ error, success }: { error: unknown; success?: boolean }) {
  const { t } = useTranslation();
  if (error) {
    const code = error instanceof ApiError ? error.code : '';
    return (
      <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
        {t(`auth.errors.${code}`, { defaultValue: t('auth.errors.DEFAULT') })}
      </p>
    );
  }
  if (success)
    return (
      <p role="status" className="rounded-lg bg-muted p-3 text-sm">
        {t('auth.success')}
      </p>
    );
  return null;
}
export function LoginForm() {
  const { t } = useTranslation(),
    navigate = useNavigate(),
    actions = useAuthActions();
  const form = useForm<z.input<typeof loginSchema>, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });
  const mutation = useMutation({
    mutationFn: actions.login,
    onSuccess: () => navigate('/app/settings/profile', { replace: true }),
  });
  return (
    <form className="space-y-5" onSubmit={form.handleSubmit((value) => mutation.mutate(value))}>
      <FormField
        label={t('auth.email')}
        type="email"
        autoComplete="email"
        error={!!form.formState.errors.email}
        {...form.register('email')}
      />
      <FormField
        label={t('auth.password')}
        type="password"
        autoComplete="current-password"
        error={!!form.formState.errors.password}
        {...form.register('password')}
      />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" {...form.register('rememberMe')} />
        {t('auth.remember')}
      </label>
      <Feedback error={mutation.error} />
      <Button className="w-full" type="submit" disabled={mutation.isPending}>
        {t(mutation.isPending ? 'auth.working' : 'auth.login')}
      </Button>
      <div className="flex flex-wrap justify-between gap-4 text-sm text-primary">
        <Link to="/auth/forgot-password">{t('auth.forgot')}</Link>
        <Link to="/auth/register">{t('auth.register')}</Link>
      </div>
    </form>
  );
}
export function RegisterForm() {
  const { t } = useTranslation();
  const form = useForm<z.infer<typeof registerFormSchema>>({
    resolver: zodResolver(registerFormSchema),
  });
  const mutation = useMutation({
    mutationFn: (value: z.infer<typeof registerFormSchema>) => {
      const { confirmPassword, ...body } = value;
      void confirmPassword;
      return submitPublic('/auth/register', body);
    },
  });
  if (mutation.isSuccess)
    return (
      <div className="space-y-5">
        <p role="status">{t('auth.registered')}</p>
        <Link className="text-primary" to="/auth/login">
          {t('auth.login')}
        </Link>
      </div>
    );
  return (
    <form className="space-y-5" onSubmit={form.handleSubmit((value) => mutation.mutate(value))}>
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
        label={t('auth.email')}
        type="email"
        autoComplete="email"
        error={!!form.formState.errors.email}
        {...form.register('email')}
      />
      <FormField
        label={t('auth.password')}
        type="password"
        autoComplete="new-password"
        error={!!form.formState.errors.password}
        {...form.register('password')}
      />
      <p className="text-sm text-muted-foreground">{t('auth.passwordHint')}</p>
      <FormField
        label={t('auth.confirmPassword')}
        type="password"
        autoComplete="new-password"
        error={!!form.formState.errors.confirmPassword}
        {...form.register('confirmPassword')}
      />
      <label className="flex min-h-11 gap-3 text-sm">
        <input type="checkbox" {...form.register('terms')} />
        {t('auth.terms')}
      </label>
      <p className="text-sm text-muted-foreground">{t('auth.termsDetail')}</p>
      {form.formState.errors.terms && <p role="alert">{t('auth.invalidField')}</p>}
      <Feedback error={mutation.error} />
      <Button className="w-full" type="submit" disabled={mutation.isPending}>
        {t(mutation.isPending ? 'auth.working' : 'auth.register')}
      </Button>
      <Link className="block text-sm text-primary" to="/auth/login">
        {t('auth.login')}
      </Link>
    </form>
  );
}
export function ForgotForm() {
  const { t } = useTranslation();
  const form = useForm<z.infer<typeof emailInputSchema>>({
    resolver: zodResolver(emailInputSchema),
  });
  const mutation = useMutation({
    mutationFn: (value: z.infer<typeof emailInputSchema>) =>
      submitPublic('/auth/forgot-password', value),
  });
  return (
    <form className="space-y-5" onSubmit={form.handleSubmit((value) => mutation.mutate(value))}>
      <FormField
        type="email"
        label={t('auth.email')}
        autoComplete="email"
        error={!!form.formState.errors.email}
        {...form.register('email')}
      />
      <Feedback error={mutation.error} />
      {mutation.isSuccess && <p role="status">{t('auth.recoverySent')}</p>}
      <Button type="submit" disabled={mutation.isPending}>
        {t(mutation.isPending ? 'auth.working' : 'auth.sendLink')}
      </Button>
      <Link className="block text-sm text-primary" to="/auth/login">
        {t('auth.login')}
      </Link>
    </form>
  );
}
export function ResetForm({ token }: { token: string }) {
  const { t } = useTranslation();
  const form = useForm<z.infer<typeof resetFormSchema>>({
    resolver: zodResolver(resetFormSchema),
    defaultValues: { token },
  });
  const mutation = useMutation({
    mutationFn: (value: z.infer<typeof resetFormSchema>) =>
      submitPublic('/auth/reset-password', { token: value.token, password: value.password }),
    onSuccess: () => clearSession(),
  });
  return (
    <form className="space-y-5" onSubmit={form.handleSubmit((value) => mutation.mutate(value))}>
      <input type="hidden" {...form.register('token')} />
      <FormField
        type="password"
        label={t('auth.newPassword')}
        autoComplete="new-password"
        error={!!form.formState.errors.password}
        {...form.register('password')}
      />
      <FormField
        type="password"
        label={t('auth.confirmPassword')}
        autoComplete="new-password"
        error={!!form.formState.errors.confirmPassword}
        {...form.register('confirmPassword')}
      />
      <Feedback error={mutation.error} success={mutation.isSuccess} />
      {!mutation.isSuccess && (
        <Button type="submit" disabled={mutation.isPending || !token}>
          {t(mutation.isPending ? 'auth.working' : 'auth.reset')}
        </Button>
      )}
      {!token && <p role="alert">{t('auth.errors.TOKEN_INVALID')}</p>}
      <Link className="block text-primary" to="/auth/login">
        {t('auth.login')}
      </Link>
    </form>
  );
}
export function PasswordForm() {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const form = useForm<z.infer<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
  });
  const mutation = useMutation({
    mutationFn: (value: z.infer<typeof passwordFormSchema>) =>
      requestJson('/auth/password', apiResponseSchema(successSchema), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: value.currentPassword, password: value.password }),
      }),
    onSuccess: () => clearSession(),
  });
  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit((value) => {
        if (confirm) mutation.mutate(value);
        else setConfirm(true);
      })}
    >
      <h2 className="text-xl font-semibold">{t('auth.changePassword')}</h2>
      <FormField
        label={t('auth.currentPassword')}
        type="password"
        autoComplete="current-password"
        error={!!form.formState.errors.currentPassword}
        {...form.register('currentPassword')}
      />
      <FormField
        label={t('auth.newPassword')}
        type="password"
        autoComplete="new-password"
        error={!!form.formState.errors.password}
        {...form.register('password')}
      />
      <FormField
        label={t('auth.confirmPassword')}
        type="password"
        autoComplete="new-password"
        error={!!form.formState.errors.confirmPassword}
        {...form.register('confirmPassword')}
      />
      <p className="text-sm text-muted-foreground">{t('auth.passwordRevokes')}</p>
      <Feedback error={mutation.error} />
      {confirm && <p role="status">{t('auth.confirmChange')}</p>}
      <Button type="submit" disabled={mutation.isPending}>
        {t(mutation.isPending ? 'auth.working' : confirm ? 'auth.confirm' : 'auth.changePassword')}
      </Button>
    </form>
  );
}
