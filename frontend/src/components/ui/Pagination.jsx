/**
 * Pagination.jsx — Reusable, accessible pagination component.
 *
 * Props:
 *   page        {number}   current page (1-based)
 *   totalPages  {number}   total number of pages
 *   total       {number}   total record count (for "Page X of Y / N records" label)
 *   onPageChange {fn}      (newPage: number) => void
 *   isLoading   {boolean}  dims the controls while fetching next page
 *   siblings    {number}   how many pages to show either side of current (default 1)
 *
 * Usage:
 *   <Pagination
 *     page={page}
 *     totalPages={totalPages}
 *     total={total}
 *     onPageChange={setPage}
 *     isLoading={isLoading}
 *   />
 */

import { useMemo } from "react";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Build the array of page numbers / "..." sentinels to render. */
function buildPageRange(current, total, siblings = 1) {
  // Always show: first, last, current ± siblings
  const delta = siblings + 2; // window either side of current
  const range = [];

  for (
    let i = Math.max(2, current - siblings);
    i <= Math.min(total - 1, current + siblings);
    i++
  ) {
    range.push(i);
  }

  // Left gap
  if (current - siblings > 2) range.unshift("...");
  // Right gap
  if (current + siblings < total - 1) range.push("...");

  return [1, ...range, ...(total > 1 ? [total] : [])];
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  isLoading = false,
  siblings  = 1,
}) {
  if (!totalPages || totalPages <= 1) return null;

  const pages = useMemo(
    () => buildPageRange(page, totalPages, siblings),
    [page, totalPages, siblings]
  );

  const handlePage = (target) => {
    if (target === page || target < 1 || target > totalPages) return;
    onPageChange(target);
  };

  return (
    <div
      className={`flex flex-col items-center gap-3 mt-8 transition-opacity duration-200 ${
        isLoading ? "opacity-60 pointer-events-none" : "opacity-100"
      }`}
      role="navigation"
      aria-label="Pagination"
    >
      {/* Page info */}
      {total != null && (
        <p className="text-xs text-ink-400 font-medium">
          Page <span className="text-ink-700 font-semibold">{page}</span> of{" "}
          <span className="text-ink-700 font-semibold">{totalPages}</span>
          {total > 0 && (
            <>
              {" "}
              &mdash;{" "}
              <span className="text-ink-700 font-semibold">
                {total.toLocaleString("en-IN")}
              </span>{" "}
              records
            </>
          )}
        </p>
      )}

      {/* Controls row */}
      <div className="flex items-center gap-1.5">
        {/* Previous */}
        <PageButton
          onClick={() => handlePage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          ← Prev
        </PageButton>

        {/* Page numbers */}
        {pages.map((p, idx) =>
          p === "..." ? (
            <span
              key={`ellipsis-${idx}`}
              className="w-9 h-9 flex items-center justify-center text-ink-400 text-sm select-none"
            >
              …
            </span>
          ) : (
            <PageButton
              key={p}
              onClick={() => handlePage(p)}
              active={page === p}
              aria-label={`Page ${p}`}
              aria-current={page === p ? "page" : undefined}
            >
              {p}
            </PageButton>
          )
        )}

        {/* Next */}
        <PageButton
          onClick={() => handlePage(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          Next →
        </PageButton>
      </div>
    </div>
  );
}

// ── Sub-component: individual button ─────────────────────────────────────────

function PageButton({ children, onClick, disabled, active, ...rest }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={[
        "min-w-[2.25rem] h-9 px-3 rounded-xl text-sm font-semibold",
        "transition-all duration-150 focus-visible:outline-none",
        "focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2",
        "disabled:opacity-40 disabled:cursor-not-allowed",
        active
          ? "bg-ink-900 text-white shadow-sm"
          : "border-2 border-ink-200 text-ink-600 hover:border-ink-400 hover:bg-ink-50 bg-white",
      ].join(" ")}
      {...rest}
    >
      {children}
    </button>
  );
};