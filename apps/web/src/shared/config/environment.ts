import { z } from 'zod';
export const webEnvironmentSchema = z.object({
  VITE_API_URL: z
    .string()
    .default('/api/v1')
    .refine((value) => {
      if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\'))
        return !value.includes('?') && !value.includes('#');
      try {
        const url = new URL(value);
        return (
          ['https:', 'http:'].includes(url.protocol) &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash
        );
      } catch {
        return false;
      }
    }, 'Expected an HTTP(S) URL or an absolute same-origin path'),
});
export function parseWebEnvironment(input: Record<string, unknown>) {
  const parsed = webEnvironmentSchema.safeParse(input);
  if (!parsed.success) throw new Error('Invalid public configuration: VITE_API_URL');
  return parsed.data;
}
export const environment = parseWebEnvironment(import.meta.env);
