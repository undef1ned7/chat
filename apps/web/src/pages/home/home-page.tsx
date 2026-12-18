import { Link } from 'react-router';
import { MessageCircle, ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppearanceControls } from '@/features/appearance';
export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 sm:px-10">
      <a className="skip-link" href="#main">
        {t('skip')}
      </a>
      <header className="flex flex-wrap items-center justify-between gap-6 border-b border-border py-6">
        <a
          href="/"
          aria-label="Relay Chat"
          className="flex items-center gap-3 font-semibold tracking-tight"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <MessageCircle aria-hidden="true" size={22} />
          </span>
          Relay Chat
        </a>
        <AppearanceControls />
      </header>
      <main
        id="main"
        className="grid flex-1 items-center gap-12 py-16 md:grid-cols-[1.3fr_1fr] md:py-24"
      >
        <section>
          <p className="mb-5 text-sm font-medium text-primary">{t('eyebrow')}</p>
          <h1 className="max-w-2xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            {t('title')}
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground">
            {t('description')}
          </p>
          <div className="mt-8 flex gap-5 text-primary">
            <Link to="/auth/login">{t('auth.login')}</Link>
            <Link to="/auth/register">{t('auth.register')}</Link>
          </div>
        </section>
        <aside className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          <div className="mb-10 flex items-center justify-between text-primary">
            <MessageCircle aria-hidden="true" size={32} />
            <ArrowUpRight aria-hidden="true" size={22} />
          </div>
          <h2 className="text-xl font-semibold">{t('foundation')}</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{t('detail')}</p>
          <div className="mt-8 h-1 rounded-full bg-muted">
            <div className="h-1 w-1/5 rounded-full bg-primary" />
          </div>
        </aside>
      </main>
      <footer className="border-t border-border py-6 text-sm text-muted-foreground">
        Relay Chat · 2026
      </footer>
    </div>
  );
}
