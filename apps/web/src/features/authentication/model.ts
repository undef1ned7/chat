import { useQueryClient } from '@tanstack/react-query';
import {
  accessSchema,
  apiResponseSchema,
  ownUserSchema,
  successSchema,
  type LoginInput,
} from '@relay/contracts';
import { viewerKey } from '@/entities/viewer';
import { requestJson, getCsrf, setSession, clearSession, withSessionLock } from '@/shared/api';

export function useAuthActions() {
  const cache = useQueryClient();
  return {
    login: async (input: LoginInput) =>
      withSessionLock(async () => {
        await cache.cancelQueries();
        const csrf = await getCsrf();
        const result = await requestJson('/auth/login', apiResponseSchema(accessSchema), {
          method: 'POST',
          authenticated: false,
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify(input),
        });
        setSession({
          accessToken: result.data.accessToken,
          expiresIn: result.data.expiresIn,
          sessionId: result.data.sessionId,
          generation: result.data.generation,
        });
        cache.setQueryData(
          viewerKey,
          (await requestJson('/users/me', apiResponseSchema(ownUserSchema))).data,
        );
      }),
    logout: async (all = false) => {
      await requestJson(
        all ? '/auth/logout-all' : '/auth/logout',
        apiResponseSchema(successSchema),
        { method: 'POST' },
      );
      clearSession();
    },
  };
}
