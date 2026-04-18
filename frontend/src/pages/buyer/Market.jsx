/**
 * Market.jsx — Vendor-first marketplace
 *
 * Browse tab lists VENDORS sorted by fastest delivery first.
 * Category chips filter to vendors that carry products in that category.
 * Clicking a vendor goes to /vendor/:id  (their full product page).
 */

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { marketplaceAPI } from "../../services/apis/index";
import NearbyProductsSection from "../../components/map/NearbyProductsSection";

const CAT_ICONS = {
  "Electronics": "⚡", "Fashion": "👗", "Groceries": "🛒",
  "Industrial": "⚙️", "Home & Living": "🏠", "Beauty": "✨",
  "Sports": "🏆", "Books": "📚", "Food": "🍎", "Health": "💊",
  "Toys": "🧸", "Automotive": "🚗",
};

// ── ETA-based tag config (matches backend getDeliveryTag) ────────────────────
function etaTagStyle(tag) {
  if (tag === "Express") return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500", label: "⚡ Express" };
  if (tag === "Fast")    return { bg: "bg-sky-50",     text: "text-sky-700",     border: "border-sky-200",     dot: "bg-sky-500",     label: "🚀 Fast"    };
  return                        { bg: "bg-stone-50",  text: "text-stone-600",  border: "border-stone-200",  dot: "bg-stone-400",  label: "🚚 Standard" };
}

// Derive the ETA tag from vendor data:
// If vendor has real eta attached, use it. Otherwise fall back to deliverySpeed → deliverySpeedScore.
function resolveVendorTag(vendor) {
  // Real ETA tag from backend (set when buyer location is known)
  if (vendor.tag) return etaTagStyle(vendor.tag);
  // Fallback: derive from deliverySpeed field (new model field)
  if (vendor.deliverySpeed === "fast")   return etaTagStyle("Express");
  if (vendor.deliverySpeed === "medium") return etaTagStyle("Fast");
  if (vendor.deliverySpeed === "slow")   return etaTagStyle("Standard");
  // Legacy fallback: deliverySpeedScore
  if (vendor.deliverySpeedScore >= 9) return etaTagStyle("Express");
  if (vendor.deliverySpeedScore >= 7) return etaTagStyle("Fast");
  return etaTagStyle("Standard");
}

function VendorCard({ vendor }) {
  const navigate = useNavigate();
  const s = resolveVendorTag(vendor);
  const images = vendor.sampleImages?.filter(Boolean) || [];
  const hasImages = images.length > 0;

  // Pick a deterministic accent color per vendor for the no-image state
  const accentPalette = [
    { bg: "from-violet-500 to-indigo-600", light: "bg-violet-50", text: "text-violet-600" },
    { bg: "from-rose-500 to-pink-600",     light: "bg-rose-50",   text: "text-rose-600"   },
    { bg: "from-amber-500 to-orange-500",  light: "bg-amber-50",  text: "text-amber-600"  },
    { bg: "from-teal-500 to-emerald-600",  light: "bg-teal-50",   text: "text-teal-600"   },
    { bg: "from-sky-500 to-blue-600",      light: "bg-sky-50",    text: "text-sky-600"    },
  ];
  const accent = accentPalette[(vendor.shopName?.charCodeAt(0) || 0) % accentPalette.length];

  return (
    <div
      onClick={() => navigate(`/vendor/${vendor._id}`)}
      className="group bg-white rounded-2xl overflow-hidden cursor-pointer border border-gray-100 hover:border-gray-200 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col"
    >
      {/* Hero area — product images or branded banner */}
      <div className="relative overflow-hidden flex-shrink-0" style={{ height: "160px" }}>
        {hasImages ? (
          images.length === 1 ? (
            <img src={images[0]} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          ) : (
            <div className="grid grid-cols-2 h-full gap-px bg-gray-100">
              {images.slice(0, 4).map((img, i) => (
                <img key={i} src={img} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              ))}
            </div>
          )
        ) : (
          /* Clean branded banner when no images */
          <div className={`w-full h-full bg-gradient-to-br ${accent.bg} flex flex-col items-center justify-center gap-2`}>
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center">
              <span className="text-2xl font-black text-white">{(vendor.shopName || "?")[0].toUpperCase()}</span>
            </div>
            <span className="text-white/80 text-xs font-medium tracking-wide uppercase">{vendor.businessType || "Shop"}</span>
          </div>
        )}

        {/* ETA badge — overlaid on image */}
        <div className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border backdrop-blur-sm ${s.bg} ${s.text} ${s.border} shadow-sm`}>
          <span className={`w-1.5 h-1.5 rounded-full ${s.dot} animate-pulse`} />
          {s.label}
          {vendor.eta != null && <span className="opacity-70 font-normal">~{vendor.eta}m</span>}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col flex-1">
        <h3 className="font-bold text-gray-900 text-sm leading-tight line-clamp-1 group-hover:text-indigo-600 transition-colors">
          {vendor.shopName}
        </h3>

        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-[11px] text-gray-400 font-medium uppercase tracking-wide">
            {vendor.businessType}
          </span>
          {vendor.city && (
            <>
              <span className="text-gray-200">·</span>
              <span className="text-[11px] text-gray-400 flex items-center gap-0.5">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" className="text-gray-300"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                {vendor.city}
              </span>
            </>
          )}
        </div>

        {/* Delivery info — clean pill */}
        <div className="mt-3 flex items-center gap-1.5">
          <div className="flex items-center gap-1 bg-gray-50 border border-gray-100 rounded-lg px-2.5 py-1.5 text-[11px] text-gray-500 font-medium">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400">
              <path d="M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h11a2 2 0 012 2v3"/>
              <rect x="9" y="11" width="14" height="10" rx="1"/>
              <circle cx="12" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
            </svg>
            {vendor.freeDeliveryDistanceKm === 0 && vendor.deliveryChargePerKm === 0
              ? <span className="text-green-600 font-semibold">Free delivery</span>
              : vendor.freeDeliveryDistanceKm > 0
                ? <>Free up to {vendor.freeDeliveryDistanceKm} km{vendor.deliveryChargePerKm > 0 ? ` · ₹${vendor.deliveryChargePerKm}/km` : ""}</>
                : vendor.deliveryChargePerKm > 0
                  ? <>₹{vendor.deliveryChargePerKm}/km</>
                  : "Delivery info N/A"
            }
          </div>
        </div>

        {/* Footer */}
        <div className="mt-auto pt-3 mt-3 flex items-center justify-between">
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${vendor.productCount > 0 ? `${accent.light} ${accent.text}` : "bg-gray-50 text-gray-400"}`}>
            {vendor.productCount > 0 ? `${vendor.productCount} product${vendor.productCount !== 1 ? "s" : ""}` : "No products yet"}
          </span>
          <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-600 transition-colors flex items-center gap-1">
            Shop
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </span>
        </div>
      </div>
    </div>
  );
}

function VendorSkeleton() {
  return (
    <div className="bg-white rounded-2xl overflow-hidden animate-pulse border border-gray-100">
      <div className="bg-gray-100" style={{ height: "160px" }} />
      <div className="p-4 space-y-3">
        <div className="h-4 w-3/4 bg-gray-100 rounded-lg" />
        <div className="h-3 w-1/2 bg-gray-100 rounded-lg" />
        <div className="h-8 w-full bg-gray-100 rounded-lg mt-1" />
        <div className="flex justify-between pt-1">
          <div className="h-5 w-20 bg-gray-100 rounded-md" />
          <div className="h-4 w-12 bg-gray-100 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export default function Market() {
  const [activeTab, setActiveTab]                   = useState("browse");
  const [categoryTree, setCategoryTree]             = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedCategoryName, setSelectedCategoryName] = useState("All Vendors");
  const [catLoading, setCatLoading]                 = useState(true);
  const [vendors, setVendors]                       = useState([]);
  const [pagination, setPagination]                 = useState({ currentPage: 1, totalPages: 1, totalVendors: 0 });
  const [page, setPage]                             = useState(1);
  const [loading, setLoading]                       = useState(false);
  const [error, setError]                           = useState("");
  const [searchInput, setSearchInput]               = useState("");
  const [searchQ, setSearchQ]                       = useState("");

  useEffect(() => {
    setCatLoading(true);
    marketplaceAPI.getCategoryTree()
      .then((res) => setCategoryTree(res.data?.data || []))
      .catch(() => {})
      .finally(() => setCatLoading(false));
  }, []);

  const fetchVendors = useCallback(() => {
    if (activeTab !== "browse") return;
    setLoading(true);
    setError("");
    const params = { page, limit: 12 };
    if (selectedCategoryId) params.categoryId = selectedCategoryId;
    if (searchQ.trim())     params.q          = searchQ.trim();
    marketplaceAPI.getMarketplaceVendors(params)
      .then((res) => {
        const d = res.data?.data;
        setVendors(d?.vendors || []);
        setPagination(d?.pagination || { currentPage: 1, totalPages: 1, totalVendors: 0 });
      })
      .catch(() => setError("Failed to load vendors"))
      .finally(() => setLoading(false));
  }, [activeTab, page, selectedCategoryId, searchQ]);

  useEffect(() => { fetchVendors(); }, [fetchVendors]);

  const selectCategory = (id, name) => { setSelectedCategoryId(id); setSelectedCategoryName(name); setPage(1); };
  const handleSearch   = (e) => { e.preventDefault(); setSearchQ(searchInput); setPage(1); };
  const clearSearch    = () => { setSearchInput(""); setSearchQ(""); setPage(1); };

  return (
    <div className="min-h-screen bg-ink-50">
      <div className="max-w-screen-xl mx-auto px-4 py-4">

        {/* Tabs */}
        <div className="flex items-center gap-1 mb-4 bg-white border border-gray-200 rounded-2xl p-1 w-fit shadow-sm">
          {[
            { key: "browse", label: "🏪 Browse Vendors" },
            { key: "nearby", label: "📍 Nearby Vendors" },
          ].map(({ key, label }) => (
            <button key={key} onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition ${
                activeTab === key ? "bg-black text-white shadow" : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
              }`}>
              {label}
            </button>
          ))}
        </div>

        {activeTab === "nearby" && <NearbyProductsSection />}

        {activeTab === "browse" && (
          <>
            {/* Hero */}
            <div className="mb-5 flex items-center gap-3 p-4 bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-100 rounded-2xl">
              <span className="text-2xl">⚡</span>
              <div>
                <p className="text-sm font-bold text-ink-900">Vendors sorted by fastest delivery</p>
                <p className="text-xs text-ink-500 mt-0.5">Express vendors at the top — shop and get it fast.</p>
              </div>
            </div>

            {/* Category chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none mb-4">
              <button onClick={() => selectCategory(null, "All Vendors")}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap flex-shrink-0 transition border ${
                  !selectedCategoryId ? "bg-gray-900 text-white border-gray-900 shadow" : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
                }`}>
                🏪 All
              </button>
              {catLoading
                ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-9 w-24 bg-gray-100 rounded-full animate-pulse flex-shrink-0" />)
                : categoryTree.map((cat) => (
                    <button key={cat._id} onClick={() => selectCategory(cat._id, cat.name)}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap flex-shrink-0 transition border ${
                        selectedCategoryId === cat._id ? "bg-gray-900 text-white border-gray-900 shadow" : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
                      }`}>
                      <span>{CAT_ICONS[cat.name] || "🛍️"}</span>{cat.name}
                    </button>
                  ))
              }
            </div>

            {/* Toolbar */}
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-gray-900">{selectedCategoryName}</h2>
                {!loading && pagination.totalVendors > 0 && (
                  <span className="text-sm text-gray-400">{pagination.totalVendors} vendor{pagination.totalVendors !== 1 ? "s" : ""}</span>
                )}
              </div>
              <form onSubmit={handleSearch} className="flex items-center gap-2">
                <div className="relative">
                  <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search shops..." className="text-sm border border-gray-200 rounded-xl pl-9 pr-3 py-2 focus:outline-none focus:ring-1 focus:ring-black bg-white w-44" />
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                  </svg>
                </div>
                {searchQ && <button type="button" onClick={clearSearch} className="text-xs text-ink-400 hover:text-ink-700 px-2 py-1 rounded-lg hover:bg-ink-100 transition">✕ Clear</button>}
              </form>
            </div>

            {/* ETA tag legend */}
            <div className="flex flex-wrap gap-2 mb-5 items-center">
              {["Express", "Fast", "Standard"].map((tag) => {
                const s = etaTagStyle(tag);
                return <span key={tag} className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${s.bg} ${s.text} ${s.border}`}>{s.label}</span>;
              })}
              <span className="text-[11px] text-ink-400">← based on delivery speed · share location for real ETAs</span>
            </div>

            {/* Grid */}
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 12 }).map((_, i) => <VendorSkeleton key={i} />)}
              </div>
            ) : error ? (
              <div className="text-center py-12 text-red-500 text-sm">{error}</div>
            ) : vendors.length === 0 ? (
              <div className="text-center py-16 text-gray-400">
                <div className="text-5xl mb-3">🏪</div>
                <p className="text-base font-medium text-gray-600">No vendors found</p>
                <p className="text-sm mt-1">{selectedCategoryId ? "No vendors carry products in this category yet." : "Vendors are joining every day — check back soon."}</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {vendors.map((v) => <VendorCard key={v._id} vendor={v} />)}
                </div>
                {pagination.totalPages > 1 && (
                  <div className="flex justify-center gap-2 mt-8">
                    <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                      className="px-4 py-2 text-sm border border-gray-300 rounded-xl disabled:opacity-40 hover:bg-gray-50 transition">← Prev</button>
                    <span className="px-4 py-2 text-sm text-gray-600">{page} / {pagination.totalPages}</span>
                    <button onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} disabled={page === pagination.totalPages}
                      className="px-4 py-2 text-sm border border-gray-300 rounded-xl disabled:opacity-40 hover:bg-gray-50 transition">Next →</button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
