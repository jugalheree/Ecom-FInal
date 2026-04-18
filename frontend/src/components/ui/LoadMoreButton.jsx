/**
 * LoadMoreButton.jsx — Drop-in "Load More" button for useInfiniteQuery.
 *
 * Props:
 *   fetchNextPage  {fn}      from useInfiniteQuery
 *   hasNextPage    {boolean} from useInfiniteQuery
 *   isFetchingNextPage {boolean} from useInfiniteQuery
 *   label          {string}  optional custom label
 *
 * Usage:
 *   const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
 *     useVendorReturnsInfinite({ limit: 10 });
 *
 *   const returns = data?.pages.flatMap((p) => p.data) ?? [];
 *
 *   <>
 *     {returns.map(ret => <ReturnCard key={ret._id} ret={ret} />)}
 *     <LoadMoreButton
 *       fetchNextPage={fetchNextPage}
 *       hasNextPage={hasNextPage}
 *       isFetchingNextPage={isFetchingNextPage}
 *     />
 *   </>
 */

export default function LoadMoreButton({
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    label = "Load more",
  }) {
    if (!hasNextPage) return null;
  
    return (
      <div className="flex justify-center mt-6">
        <button
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl border-2 border-ink-200
                     text-sm font-semibold text-ink-700 bg-white
                     hover:border-ink-400 hover:bg-ink-50
                     disabled:opacity-60 disabled:cursor-not-allowed
                     transition-all duration-150"
        >
          {isFetchingNextPage ? (
            <>
              <span className="w-4 h-4 border-2 border-ink-300 border-t-ink-700 rounded-full animate-spin" />
              Loading…
            </>
          ) : (
            label
          )}
        </button>
      </div>
    );
  };