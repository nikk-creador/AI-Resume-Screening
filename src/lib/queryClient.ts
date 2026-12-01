import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '../services/api/client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const retryable =
          !(error instanceof ApiError) ||
          error.status === 0 ||
          error.status === 408 ||
          error.status === 429 ||
          error.status >= 500;
        return retryable && failureCount < 1;
      },
    },
  },
});
