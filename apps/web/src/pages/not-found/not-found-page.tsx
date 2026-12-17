import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui';
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-6">
      <p className="text-primary">404</p>
      <h1 className="text-3xl font-semibold">{t('notFound')}</h1>
      <p>{t('notFoundDetail')}</p>
      <Button asChild>
        <Link to="/">{t('back')}</Link>
      </Button>
    </main>
  );
}
