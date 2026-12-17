import { useQuery } from '@tanstack/react-query';
import { ownUserSchema, apiResponseSchema, type OwnUser } from '@relay/contracts';
import { ApiError, requestJson, refreshSession } from '@/shared/api';
export const viewerKey = ['viewer'] as const;
export function useViewer() {
  return useQuery<OwnUser | null>({
    queryKey: viewerKey,
    retry: false,
    staleTime: 30000,
    queryFn: async ({ signal }) => {
      try {
        await refreshSession(signal);
        return (await requestJson('/users/me', apiResponseSchema(ownUserSchema), { signal })).data;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.code === 'REFRESH_IN_PROGRESS')
        )
          return null;
        throw error;
      }
    },
  });
}
