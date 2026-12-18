import { useQuery } from '@tanstack/react-query';
import { ownUserSchema, apiResponseSchema, type OwnUser } from '@relay/contracts';
import { ApiError, requestJson, refreshSession } from '@/shared/api';
import { getSessionIdentity } from '@/shared/api/session-identity';
export const viewerKey = ['viewer'] as const;
export function useViewer() {
  return useQuery<OwnUser | null>({
    queryKey: viewerKey,
    retry: false,
    staleTime: 30000,
    queryFn: async ({ signal }) => {
      const sessionAtStart = getSessionIdentity();
      try {
        await refreshSession(signal);
        if (getSessionIdentity()?.sessionId !== sessionAtStart?.sessionId) {
          return null;
        }
        return (await requestJson('/users/me', apiResponseSchema(ownUserSchema), { signal })).data;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 401 ||
            error.code === 'REFRESH_IN_PROGRESS' ||
            error.code === 'SESSION_INVALID')
        )
          return null;
        throw error;
      }
    },
  });
}
