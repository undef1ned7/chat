import { beforeEach, describe, expect, it } from 'vitest';
import { i18n } from '@/shared/locales/i18n';
import { useAppearance } from '@/features/appearance';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './app';
describe('application shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('ru');
    useAppearance.setState({ theme: 'system' });
  });
  it('switches language and theme through labelled controls', async () => {
    window.history.replaceState({}, '', '/');
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Язык'), 'en');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Stay close. Keep the conversation going.',
      }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    await user.selectOptions(screen.getByLabelText('Theme'), 'dark');
    expect(document.documentElement).toHaveClass('dark');
  });
  it('renders a recoverable unknown route', () => {
    window.history.replaceState({}, '', '/missing');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/');
  });
});
