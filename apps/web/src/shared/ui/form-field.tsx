import { useId, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
export function FormField({
  label,
  error,
  type = 'text',
  ...props
}: ComponentProps<'input'> & { label: string; error?: boolean }) {
  const id = useId();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          {...props}
          id={id}
          type={type === 'password' && visible ? 'text' : type}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-primary"
        />
        {type === 'password' && (
          <button
            type="button"
            className="px-2 text-sm text-primary"
            onClick={() => setVisible(!visible)}
            aria-label={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
          >
            {t(visible ? 'auth.hide' : 'auth.show')}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-red-600 dark:text-red-400">
          {t('auth.invalidField')}
        </p>
      )}
    </div>
  );
}
