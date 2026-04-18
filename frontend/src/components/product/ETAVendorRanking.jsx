/**
 * ETAVendorRanking.jsx
 *
 * Displays a ranked list of vendors for a product, sorted by ETA.
 * Requires buyer GPS coordinates (from sessionStorage or GPS prompt).
 *
 * Props:
 *   productId  {string}  — the product being viewed
 *   onBuyFrom  {fn}      — called with vendorId when buyer picks a vendor
 */

import { useState, useEffect } from "react";
import { marketplaceAPI } from "../../services/apis/index";

// ── Tag badge config ─────────────────────────────────────────────────────────
const TAG_CONFIG = {
  Express: {
    label: "⚡ Express",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
  },
  Fast: {
    label: "🚀 Fast",
    bg: "bg-sky-50",
    border: "border-sky-200",
    text: "text-sky-700",
    dot: "bg-sky-500",
  },
  Standard: {
    label: "🚚 Standard",
    bg: "bg-stone-50",
    border: "border-stone-200",
    text: "text-stone-600",
    dot: "bg-stone-400",
  },
};

// ── Skeleton row ─────────────────────────────────────────────────────────────
function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 px-4 py-3 rounded-xl border border-stone-100 animate-pulse">
      <div className="w-8 h-8 rounded-full bg-stone-200" />
      <div className="flex-1 space-y-2">
        <div className="h-3.5 bg-stone-200 rounded w-1/3" />
        <div className="h-3 bg-stone-100 rounded w-1/4" />
      </div>
      <div className="h-6 w-20 bg-stone-200 rounded-full" />
      <div className="h-8 w-24 bg-stone-200 rounded-lg" />
    </div>
  );
}

// ── Single vendor row ─────────────────────────────────────────────────────────
function VendorRow({ vendor, rank, onBuyFrom }) {
  const tagConf = TAG_CONFIG[vendor.tag] ?? TAG_CONFIG.Standard;

  return (
    <div
      className={`relative flex items-center gap-4 px-4 py-3 rounded-xl border transition-all
        ${vendor.isFastest
          ? "border-amber-300 bg-amber-50/60 shadow-sm"
          : "border-stone-100 bg-white hover:border-stone-200 hover:shadow-sm"
        }`}
    >
      {/* Rank bubble */}
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold
          ${vendor.isFastest ? "bg-amber-400 text-white" : "bg-stone-100 text-stone-500"}`}
      >
        {rank}
      </div>

      {/* Name + distance */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-stone-800 text-sm truncate">
            {vendor.name}
          </span>
          {vendor.isFastest && (
            <span className="text-[10px] font-bold bg-amber-400 text-white px-1.5 py-0.5 rounded-full leading-none">
              FASTEST
            </span>
          )}
        </div>
        <p className="text-xs text-stone-400 mt-0.5">
          {vendor.distance} km away
        </p>
      </div>

      {/* ETA + tag */}
      <div className="flex flex-col items-end gap-1.5">
        <span className="text-sm font-bold text-stone-700">
          ~{vendor.eta} min
        </span>
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border
            ${tagConf.bg} ${tagConf.border} ${tagConf.text}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${tagConf.dot}`} />
          {tagConf.label}
        </span>
      </div>

      {/* CTA */}
      {onBuyFrom && (
        <button
          onClick={() => onBuyFrom(vendor.vendorId)}
          className={`ml-2 flex-shrink-0 text-xs font-semibold px-3 py-2 rounded-lg transition-colors
            ${vendor.isFastest
              ? "bg-amber-400 hover:bg-amber-500 text-white"
              : "bg-stone-800 hover:bg-stone-900 text-white"
            }`}
        >
          Buy here
        </button>
      )}
    </div>
  );
}

// ── GPS prompt ────────────────────────────────────────────────────────────────
function GPSPrompt({ onLocate, loading }) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-xl">
        📍
      </div>
      <div>
        <p className="text-sm font-semibold text-stone-700">
          Share your location
        </p>
        <p className="text-xs text-stone-400 mt-0.5">
          We'll show which vendors can reach you fastest
        </p>
      </div>
      <button
        onClick={onLocate}
        disabled={loading}
        className="text-xs font-semibold bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-white px-4 py-2 rounded-lg transition-colors"
      >
        {loading ? "Detecting…" : "Use my location"}
      </button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function ETAVendorRanking({ productId, onBuyFrom }) {
  const [vendors, setVendors] = useState([]);
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState("");

  // Restore saved buyer location from session
  useEffect(() => {
    const saved = sessionStorage.getItem("buyerLocation");
    if (saved) {
      try {
        setLocation(JSON.parse(saved));
      } catch {
        /* ignore corrupt data */
      }
    }
  }, []);

  // Fetch ranked vendors whenever location or product changes
  useEffect(() => {
    if (!location || !productId) return;
    fetchRankedVendors(location);
  }, [location, productId]);

  const fetchRankedVendors = async (loc) => {
    setLoading(true);
    setError("");
    try {
      const res = await marketplaceAPI.getETARankedVendors({
        productId,
        lat: loc.lat,
        lng: loc.lng,
      });
      setVendors(res.data?.data ?? []);
    } catch (err) {
      setError(
        err?.response?.data?.message ?? "Failed to load vendor delivery times"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGPS = () => {
    if (!navigator.geolocation) {
      setError("Location not supported by your browser.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        sessionStorage.setItem("buyerLocation", JSON.stringify(loc));
        setLocation(loc);
        setGpsLoading(false);
      },
      () => {
        setError("Couldn't detect your location. Try setting it manually.");
        setGpsLoading(false);
      },
      { timeout: 8000 }
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <section className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 bg-stone-50">
        <div>
          <h3 className="text-sm font-bold text-stone-800">
            Vendors near you
          </h3>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Ranked by estimated delivery time
          </p>
        </div>
        {location && (
          <button
            onClick={handleGPS}
            className="text-[11px] text-amber-600 hover:text-amber-700 font-medium underline underline-offset-2"
          >
            Refresh
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        {/* No location yet */}
        {!location && (
          <GPSPrompt onLocate={handleGPS} loading={gpsLoading} />
        )}

        {/* Loading skeletons */}
        {location && loading && (
          <>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </>
        )}

        {/* Error state */}
        {!loading && error && (
          <p className="text-xs text-red-500 text-center py-4">{error}</p>
        )}

        {/* Empty state */}
        {!loading && !error && location && vendors.length === 0 && (
          <p className="text-xs text-stone-400 text-center py-6">
            No vendors are currently open for this product in your area.
          </p>
        )}

        {/* Vendor rows */}
        {!loading &&
          !error &&
          vendors.map((vendor, idx) => (
            <VendorRow
              key={vendor.vendorId}
              vendor={vendor}
              rank={idx + 1}
              onBuyFrom={onBuyFrom}
            />
          ))}
      </div>

      {/* Footer note */}
      {vendors.length > 0 && (
        <p className="text-[10px] text-stone-300 text-center pb-3">
          Delivery times are estimates. Actual times may vary.
        </p>
      )}
    </section>
  );
}
