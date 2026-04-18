/**
 * useVendorQueries.js  — TanStack Query v5 hooks for all vendor data.
 *
 * Changes vs original:
 *  • useVendorOrders / useVendorReturns / useVendorProducts all accept
 *    { page, limit, ...rest } and embed those in the query key so React
 *    Query caches each page independently.
 *  • placeholderData: keepPreviousData prevents UI flicker while fetching
 *    the next page (v5 API — replaces the old `keepPreviousData: true`).
 *  • Response shape now matches the standardised paginated API:
 *      { data, page, limit, total, totalPages }
 *  • useVendorReturnsInfinite added as opt-in "Load More" alternative.
 */

import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import {
  vendorAPI,
  ratingAPI,
  scoresAPI,
  vendorExtrasAPI,
  assignmentAPI,
} from "./apis/index";

// ── Query Keys ────────────────────────────────────────────────────────────────
// Centralised so invalidations stay consistent across the app.
export const QUERY_KEYS = {
  vendorProfile:  ["vendor", "profile"],
  vendorProducts: (params) => ["vendor", "products", params],
  vendorOrders:   (params) => ["vendor", "orders",   params],
  vendorReturns:  (params) => ["vendor", "returns",  params],
  vendorRatings:  (vendorId, params) => ["vendor", "ratings", vendorId, params],
  vendorScore:    (vendorId) => ["vendor", "score", vendorId],
  vendorLowStock: ["vendor", "lowStock"],
  vendorDelivery: ["vendor", "deliveryUpdates"],
};

// ── Profile ───────────────────────────────────────────────────────────────────

export function useVendorProfile() {
  return useQuery({
    queryKey: QUERY_KEYS.vendorProfile,
    queryFn:  () => vendorAPI.getProfile().then((r) => r.data?.data),
    staleTime: 2 * 60 * 1000,
  });
}

// ── Products ──────────────────────────────────────────────────────────────────

/**
 * @param {{ page?: number, limit?: number, status?: string, search?: string }} params
 */
export function useVendorProducts({ page = 1, limit = 10, ...rest } = {}) {
  const params = { page, limit, ...rest };

  return useQuery({
    queryKey: QUERY_KEYS.vendorProducts(params),
    queryFn: () =>
      vendorAPI.products(params).then((r) => {
        const d = r.data?.data;
        // Support both old flat array and new paginated shape
        if (Array.isArray(d)) {
          return { data: d, page: 1, limit, total: d.length, totalPages: 1 };
        }
        return {
          data:       d?.products  ?? d?.data  ?? [],
          page:       d?.page      ?? d?.pagination?.currentPage ?? 1,
          limit:      d?.limit     ?? limit,
          total:      d?.total     ?? d?.pagination?.totalProducts ?? 0,
          totalPages: d?.totalPages ?? d?.pagination?.totalPages    ?? 1,
        };
      }),
    placeholderData: keepPreviousData,
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (productId) => vendorAPI.deleteProduct(productId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "products"] }),
  });
}

// ── Orders ────────────────────────────────────────────────────────────────────

/**
 * @param {{ page?: number, limit?: number, status?: string }} params
 */
export function useVendorOrders({ page = 1, limit = 10, ...rest } = {}) {
  const params = { page, limit, ...rest };

  return useQuery({
    queryKey: QUERY_KEYS.vendorOrders(params),
    queryFn: () =>
      vendorAPI.getOrders(params).then((r) => {
        const d = r.data?.data;
        // Standardised shape: { data, page, limit, total, totalPages }
        return {
          data:       d?.data       ?? d?.orders ?? [],
          page:       d?.page       ?? page,
          limit:      d?.limit      ?? limit,
          total:      d?.total      ?? d?.pagination?.total ?? 0,
          totalPages: d?.totalPages ?? d?.pagination?.totalPages ?? 1,
        };
      }),
    placeholderData: keepPreviousData,  // no flicker between pages
  });
}

export function usePackOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, productId, action }) =>
      vendorAPI.shipOrder(orderId, { productId, action }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "orders"] }),
  });
}

// ── Returns ───────────────────────────────────────────────────────────────────

/**
 * Paginated returns list.
 * @param {{ page?: number, limit?: number, status?: string }} params
 */
export function useVendorReturns({ page = 1, limit = 10, ...rest } = {}) {
  const params = { page, limit, ...rest };

  return useQuery({
    queryKey: QUERY_KEYS.vendorReturns(params),
    queryFn: () =>
      vendorAPI.getReturns(params).then((r) => {
        const d = r.data?.data;
        // Handle both old flat array and new paginated shape gracefully
        if (Array.isArray(d)) {
          return { data: d, page: 1, limit, total: d.length, totalPages: 1 };
        }
        return {
          data:       d?.data       ?? [],
          page:       d?.page       ?? page,
          limit:      d?.limit      ?? limit,
          total:      d?.total      ?? 0,
          totalPages: d?.totalPages ?? 1,
        };
      }),
    placeholderData: keepPreviousData,
  });
}

/**
 * Infinite / "Load More" alternative for returns.
 * Usage: const { data, fetchNextPage, hasNextPage } = useVendorReturnsInfinite({ limit: 10 });
 */
export function useVendorReturnsInfinite({ limit = 10, status } = {}) {
  return useInfiniteQuery({
    queryKey: ["vendor", "returns", "infinite", { limit, status }],
    queryFn: ({ pageParam = 1 }) => {
      const params = { page: pageParam, limit };
      if (status && status !== "ALL") params.status = status;
      return vendorAPI.getReturns(params).then((r) => {
        const d = r.data?.data;
        if (Array.isArray(d)) {
          return { data: d, page: 1, limit, total: d.length, totalPages: 1 };
        }
        return d;
      });
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });
}

export function useReviewReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ returnId, action, remark }) =>
      vendorAPI.reviewReturn(returnId, { action, remark }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "returns"] }),
  });
}

export function useMarkReturnPickedUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (returnId) => vendorAPI.markReturnPickedUp(returnId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "returns"] }),
  });
}

export function useMarkReturnReceived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (returnId) => vendorAPI.markReturnReceived(returnId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "returns"] }),
  });
}

export function useRefundReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ returnId, refundAmount, refundMethod }) =>
      vendorAPI.refundReturn(returnId, { refundAmount, refundMethod }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendor", "returns"] }),
  });
}

// ── Ratings ───────────────────────────────────────────────────────────────────

export function useVendorRatings(vendorId, params = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.vendorRatings(vendorId, params),
    queryFn: () =>
      ratingAPI.getVendorRatings(vendorId, { limit: 50, ...params }).then((r) => ({
        ratings: r.data?.data?.ratings ?? [],
        stats:   r.data?.data?.stats   ?? { avgRating: 0, totalRatings: 0 },
      })),
    enabled: !!vendorId,
  });
}

// ── Score ─────────────────────────────────────────────────────────────────────

export function useRecomputeVendorScore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vendorId) => scoresAPI.recomputeVendor(vendorId),
    onSuccess: (res) => {
      qc.setQueryData(QUERY_KEYS.vendorProfile, (old) =>
        old ? { ...old, vendorScore: res.data?.data?.score ?? old.vendorScore } : old
      );
    },
  });
}

// ── Dashboard extras ──────────────────────────────────────────────────────────

export function useVendorLowStock() {
  return useQuery({
    queryKey: QUERY_KEYS.vendorLowStock,
    queryFn:  () => vendorExtrasAPI.getLowStock().then((r) => r.data?.data ?? []),
    staleTime: 5 * 60 * 1000,
  });
}

export function useVendorDeliveryUpdates() {
  return useQuery({
    queryKey: QUERY_KEYS.vendorDelivery,
    queryFn: () =>
      assignmentAPI.getVendorUpdates().then((r) => r.data?.data?.slice(0, 5) ?? []),
    staleTime: 30 * 1000,
  });
};