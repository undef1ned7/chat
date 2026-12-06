import { Component, type PropsWithChildren } from 'react';
import { i18n } from '@/shared/locales/i18n';
import { Button } from '@/shared/ui';
export class ErrorBoundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="mx-auto max-w-xl p-8" role="alert">
          <h1 className="text-2xl font-semibold">{i18n.t('error')}</h1>
          <p className="my-4">{i18n.t('errorDetail')}</p>
          <Button onClick={() => window.location.reload()}>{i18n.t('reload')}</Button>
        </main>
      );
    return this.props.children;
  }
}
