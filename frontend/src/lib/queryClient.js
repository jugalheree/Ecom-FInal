/**
 * queryClient.js
 *
 * Singleton TanStack Query client shared across the entire app.
 * Import this in main.jsx to wrap the app with <QueryClientProvider>.
 *
 * Config:
 *  - staleTime 60s  → data is considered fresh for 1 min (no refetch on tab focus)
 *  - gcTime   5min  → unused cache kept for 5 min before garbage collected
 *  - retry 1        → one retry on failure (avoids hammering on auth errors)
 *  - refetchOnWindowFocus false → prevents surprise refetches when switching tabs
 */

import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime:            60 * 1000,       // 1 minute
      gcTime:               5 * 60 * 1000,   // 5 minutes
      retry:                1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});