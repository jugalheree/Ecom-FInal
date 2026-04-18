import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { marketplaceAPI } from "../../services/apis/index";
import { useCartStore } from "../../store/cartStore";
import { useToastStore } from "../../store/toastStore";

// ── Icons (inline SVG for zero dependency) ──────────────────────────────────
const Icon = {
  MapPin: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
      <circle cx="12" cy="10" r="3"/>
    </svg>
  ),
  Star: ({ filled }) => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  ),
  ShoppingCart: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
    </svg>
  ),
  Zap: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
    </svg>
  ),
  Package: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
    </svg>
  ),
  CheckBadge: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>
    </svg>
  ),
  ChevronDown: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  ),
  Grid: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
      <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
    </svg>
  ),
  List: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/>
      <line x1="8" y1="18" x2="21" y2="18"/>
      <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/>
      <line x1="3" y1="18" x2="3.01" y2="18"/>
    </svg>
  ),
};

// ── Skeleton components ──────────────────────────────────────────────────────
const Skeleton = ({ className }) => (
  <div className={`animate-pulse bg-gradient-to-r from-stone-100 via-stone-200 to-stone-100 bg-[length:200%_100%] rounded ${className}`}
    style={{ backgroundSize: "200% 100%", animation: "shimmer 1.5s infinite" }} />
);

// ── Vendor Score Ring ────────────────────────────────────────────────────────
function ScoreRing({ score }) {
  const pct = Math.min(100, Math.max(0, score || 0));
  const r = 22;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  const color = pct >= 80 ? "#16a34a" : pct >= 60 ? "#d97706" : "#dc2626";

  return (
    <div className="relative flex items-center justify-center w-16 h-16" aria-label={`Vendor score: ${pct} out of 100`} role="img">
      <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#e7e5e4" strokeWidth="5" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="5"
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
      </svg>
      <span className="absolute text-[11px] font-black text-stone-800">{pct}</span>
    </div>
  );
}

// ── Stat Pill ────────────────────────────────────────────────────────────────
function StatPill({ label, value, icon: IconComp, accent }) {
  return (
    <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-full border ${accent || "bg-white border-stone-200 text-stone-700"}`}>
      {IconComp && <span className="opacity-60"><IconComp /></span>}
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-current opacity-60 block leading-none">{label}</span>
        <span className="text-sm font-bold text-current leading-tight">{value}</span>
      </div>
    </div>
  );
}

// ── Product Card (Grid) ──────────────────────────────────────────────────────
function ProductCard({ product, onAddToCart, isAdding, onNavigate }) {
  const isOOS = product.stock === 0;
  const isLowStock = product.stock > 0 && product.stock <= 5;

  return (
    <article
      className="group relative bg-white rounded-2xl border border-stone-100 overflow-hidden hover:border-stone-300 hover:shadow-lg transition-all duration-300 flex flex-col focus-within:ring-2 focus-within:ring-amber-500 focus-within:ring-offset-2"
    >
      {/* Image */}
      <div
        className="relative aspect-square overflow-hidden bg-stone-50 cursor-pointer"
        onClick={() => onNavigate(product._id)}
      >
        {product.image ? (
          <img
            src={product.image}
            alt={product.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center" aria-hidden="true">
            <Icon.Package />
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {isOOS && (
            <span className="text-[10px] font-bold bg-stone-800 text-white px-2 py-0.5 rounded-full">Out of stock</span>
          )}
          {isLowStock && (
            <span className="text-[10px] font-bold bg-amber-500 text-white px-2 py-0.5 rounded-full">Only {product.stock} left</span>
          )}
        </div>
        {product.saleType === "B2B" && (
          <span className="absolute top-2 right-2 text-[10px] font-bold bg-blue-600 text-white px-2 py-0.5 rounded-full">B2B</span>
        )}
        {isOOS && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px]" aria-hidden="true" />
        )}
      </div>

      {/* Info */}
      <div className="p-3.5 flex flex-col flex-1 gap-2">
        <button
          onClick={() => onNavigate(product._id)}
          className="text-left focus:outline-none"
          aria-label={`View ${product.title}`}
        >
          <p className="text-[13px] font-semibold text-stone-800 leading-snug line-clamp-2">{product.title}</p>
        </button>

        <div className="flex items-center justify-between mt-auto pt-1">
          <p className="text-base font-black text-stone-900">₹{product.price?.toLocaleString("en-IN")}</p>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onAddToCart(product._id); }}
          disabled={isAdding || isOOS}
          aria-label={isOOS ? `${product.title} is out of stock` : `Add ${product.title} to cart`}
          aria-busy={isAdding}
          className={`w-full text-[12px] font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all duration-200
            ${isOOS
              ? "bg-stone-100 text-stone-400 cursor-not-allowed"
              : isAdding
              ? "bg-stone-900 text-white opacity-70 cursor-wait"
              : "bg-stone-900 text-white hover:bg-amber-600 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1"
            }`}
        >
          {isAdding
            ? <><span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" /> Adding…</>
            : isOOS
            ? "Unavailable"
            : <><Icon.ShoppingCart /> Add to Cart</>
          }
        </button>
      </div>
    </article>
  );
}

// ── Product Row (List view) ──────────────────────────────────────────────────
function ProductRow({ product, onAddToCart, isAdding, onNavigate }) {
  const isOOS = product.stock === 0;
  return (
    <article className="flex items-center gap-4 bg-white rounded-2xl border border-stone-100 p-3 hover:border-stone-300 hover:shadow-md transition-all duration-200 focus-within:ring-2 focus-within:ring-amber-500 focus-within:ring-offset-1">
      <div
        className="w-20 h-20 rounded-xl overflow-hidden bg-stone-50 flex-shrink-0 cursor-pointer"
        onClick={() => onNavigate(product._id)}
        aria-hidden="true"
      >
        {product.image
          ? <img src={product.image} alt="" className="w-full h-full object-cover" loading="lazy" />
          : <div className="w-full h-full flex items-center justify-center"><Icon.Package /></div>
        }
      </div>
      <div className="flex-1 min-w-0">
        <button onClick={() => onNavigate(product._id)} className="text-left focus:outline-none">
          <p className="text-sm font-semibold text-stone-900 line-clamp-1">{product.title}</p>
        </button>
        <p className="text-base font-black text-stone-900 mt-0.5">₹{product.price?.toLocaleString("en-IN")}</p>
        {product.stock > 0 && product.stock <= 10 && (
          <p className="text-[11px] text-amber-600 font-semibold mt-0.5">{product.stock} left</p>
        )}
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onAddToCart(product._id); }}
        disabled={isAdding || isOOS}
        aria-label={isOOS ? `${product.title} is out of stock` : `Add ${product.title} to cart`}
        aria-busy={isAdding}
        className={`flex-shrink-0 text-[12px] font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all
          ${isOOS ? "bg-stone-100 text-stone-400 cursor-not-allowed"
            : "bg-stone-900 text-white hover:bg-amber-600 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1"
          }`}
      >
        {isAdding ? "Adding…" : isOOS ? "Out of Stock" : <><Icon.ShoppingCart /> Add</>}
      </button>
    </article>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────
export default function VendorPage() {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const addToCart = useCartStore((s) => s.addToCart);
  const showToast = useToastStore((s) => s.showToast);

  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [products, setProducts] = useState([]);
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [catLoading, setCatLoading] = useState(true);
  const [vendorProfile, setVendorProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [addingToCartId, setAddingToCartId] = useState(null);
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "list"
  const [mobileCatOpen, setMobileCatOpen] = useState(false);

  const flattenTree = (nodes, depth = 0) => {
    const result = [];
    for (const node of nodes) {
      result.push({ ...node, depth });
      if (node.children?.length) result.push(...flattenTree(node.children, depth + 1));
    }
    return result;
  };

  useEffect(() => {
    if (!vendorId) return;
    setProfileLoading(true);
    marketplaceAPI.getVendorPublicProfile(vendorId)
      .then((res) => setVendorProfile(res.data?.data || null))
      .catch(() => {})
      .finally(() => setProfileLoading(false));
  }, [vendorId]);

  useEffect(() => {
    setCatLoading(true);
    marketplaceAPI.getCategoryTree()
      .then((res) => {
        const tree = res.data?.data || [];
        const flat = flattenTree(tree);
        setCategories(flat);
        if (flat.length > 0) {
          const firstLeaf = flat.find((c) => !c.hasChildren) || flat[0];
          setSelectedCategoryId(firstLeaf._id);
        }
      })
      .catch(() => {})
      .finally(() => setCatLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedCategoryId) return;
    setLoading(true);
    setProducts([]);
    marketplaceAPI.getProductsByCategory(selectedCategoryId, { page: 1, limit: 50, sort })
      .then((res) => {
        const allProducts = res.data?.data?.products || [];
        const vendorProducts = allProducts.filter(
          (p) => p.vendorId?.toString() === vendorId || p.vendorId === vendorId
        );
        setProducts(vendorProducts);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedCategoryId, sort, vendorId]);

  const handleAddToCart = useCallback(async (productId) => {
    setAddingToCartId(productId);
    const result = await addToCart(productId, 1);
    setAddingToCartId(null);
    if (result?.success !== false) showToast({ message: "Added to cart!", type: "success" });
    else showToast({ message: result.message || "Failed to add to cart", type: "error" });
  }, [addToCart, showToast]);

  const leafCategories = categories.filter((c) => !c.hasChildren);
  const vendorAddr = vendorProfile?.address;
  const vendorName = vendorProfile?.shopName || (profileLoading ? "" : "Unknown Vendor");
  const isFastestDelivery = vendorProfile?.isFastestDelivery === true;
  const selectedCatName = leafCategories.find(c => c._id === selectedCategoryId)?.name;

  return (
    <>
      {/* Shimmer keyframe */}
      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .shimmer {
          background: linear-gradient(90deg, #f5f5f4 25%, #e7e5e4 50%, #f5f5f4 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s infinite;
        }
      `}</style>

      <div className="min-h-screen bg-stone-50" id="main-content">

        {/* ── Hero / Vendor Header ─────────────────────────────────────────── */}
        <header className="bg-white border-b border-stone-100 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6">
            {profileLoading ? (
              <div className="space-y-4">
                <div className="shimmer h-4 w-24 rounded-full" />
                <div className="shimmer h-12 w-64 rounded-xl" />
                <div className="shimmer h-24 w-96 rounded-2xl" />
                <div className="flex gap-4">
                  {[1,2,3].map(i => <div key={i} className="shimmer h-12 w-28 rounded-full" />)}
                </div>
              </div>
            ) : (
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
                {/* Left — Identity */}
                <div className="flex-1">
                  {/* Back button */}
                  <button
                    onClick={() => navigate(-1)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800 mb-4 group transition-colors"
                    aria-label="Go back"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                      <path d="M19 12H5M12 5l-7 7 7 7"/>
                    </svg>
                    <span className="group-hover:underline underline-offset-2">Back</span>
                  </button>

                  {/* Store label */}
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-600 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
                      Vendor Store
                    </span>
                    {isFastestDelivery && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                        <Icon.Zap /> Fastest Delivery
                      </span>
                    )}
                    {vendorProfile?.vendorScore >= 90 && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
                        <Icon.CheckBadge /> Top Rated
                      </span>
                    )}
                  </div>

                  {/* Shop Name */}
                  <h1 className="text-4xl md:text-5xl font-black text-stone-900 tracking-tight leading-none mb-5">
                    {vendorName}
                  </h1>

                  {/* Address Card */}
                  {vendorAddr ? (
                    <address
                      className="not-italic flex items-start gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-200 max-w-md mb-5"
                      aria-label="Store address"
                    >
                      <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Icon.MapPin />
                      </span>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-stone-400 mb-1">Store Address</p>
                        {vendorAddr.line1 && <p className="text-sm font-bold text-stone-800">{vendorAddr.line1}</p>}
                        <p className="text-sm text-stone-600">{[vendorAddr.area, vendorAddr.city].filter(Boolean).join(", ")}</p>
                        <p className="text-sm text-stone-400">{[vendorAddr.state, vendorAddr.pincode].filter(Boolean).join(" — ")}</p>
                        {vendorAddr.landmark && (
                          <p className="text-xs text-stone-400 mt-1 italic">Near: {vendorAddr.landmark}</p>
                        )}
                      </div>
                    </address>
                  ) : (
                    <p className="text-sm text-stone-400 mb-5 italic">No address listed</p>
                  )}

                  {/* Stats Row */}
                  <div className="flex items-center flex-wrap gap-3" role="list" aria-label="Vendor statistics">
                    {vendorProfile?.vendorScore != null && (
                      <div role="listitem" className="flex items-center gap-3 bg-white border border-stone-200 rounded-2xl px-4 py-2.5 shadow-sm">
                        <ScoreRing score={vendorProfile.vendorScore} />
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">Vendor Score</p>
                          <p className="text-sm font-bold text-stone-700">
                            {vendorProfile.vendorScore >= 85 ? "Excellent" :
                             vendorProfile.vendorScore >= 70 ? "Good" :
                             vendorProfile.vendorScore >= 50 ? "Average" : "Needs Work"}
                          </p>
                        </div>
                      </div>
                    )}
                    {vendorProfile?.productCount > 0 && (
                      <StatPill
                        role="listitem"
                        label="Products"
                        value={vendorProfile.productCount}
                        icon={Icon.Package}
                        accent="bg-white border-stone-200 text-stone-700"
                      />
                    )}
                    {vendorProfile?.totalOrders > 0 && (
                      <StatPill
                        label="Orders"
                        value={vendorProfile.totalOrders.toLocaleString("en-IN")}
                        accent="bg-white border-stone-200 text-stone-700"
                      />
                    )}
                    {vendorProfile?.deliveryRadiusKm && (
                      <StatPill
                        label="Delivery radius"
                        value={`${vendorProfile.deliveryRadiusKm} km`}
                        accent="bg-white border-stone-200 text-stone-700"
                      />
                    )}
                  </div>
                </div>

                {/* Right — Sort + View */}
                <div className="flex items-center gap-3 flex-shrink-0 self-start">
                  {/* View toggle */}
                  <div className="flex bg-stone-100 rounded-xl p-1" role="group" aria-label="View mode">
                    <button
                      onClick={() => setViewMode("grid")}
                      aria-pressed={viewMode === "grid"}
                      aria-label="Grid view"
                      className={`p-2 rounded-lg transition-all ${viewMode === "grid" ? "bg-white shadow-sm text-stone-900" : "text-stone-400 hover:text-stone-700"}`}
                    >
                      <Icon.Grid />
                    </button>
                    <button
                      onClick={() => setViewMode("list")}
                      aria-pressed={viewMode === "list"}
                      aria-label="List view"
                      className={`p-2 rounded-lg transition-all ${viewMode === "list" ? "bg-white shadow-sm text-stone-900" : "text-stone-400 hover:text-stone-700"}`}
                    >
                      <Icon.List />
                    </button>
                  </div>

                  {/* Sort */}
                  <div className="relative">
                    <label htmlFor="sort-select" className="sr-only">Sort products</label>
                    <select
                      id="sort-select"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      className="appearance-none pl-4 pr-9 py-2.5 border-2 border-stone-200 rounded-xl text-sm font-semibold outline-none focus:border-amber-500 bg-white text-stone-900 cursor-pointer"
                    >
                      <option value="newest">Newest first</option>
                      <option value="price_low_high">Price: Low → High</option>
                      <option value="price_high_low">Price: High → Low</option>
                    </select>
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">
                      <Icon.ChevronDown />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* ── Body ────────────────────────────────────────────────────────── */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex gap-8">

          {/* ── Sidebar: Categories (Desktop) ────────────────────────────── */}
          <aside className="w-52 flex-shrink-0 hidden md:block" aria-label="Product categories">
            <div className="bg-white rounded-2xl border border-stone-100 shadow-sm overflow-hidden sticky top-24">
              <div className="px-4 py-3 border-b border-stone-50">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-stone-400">Categories</p>
              </div>
              <nav aria-label="Category navigation">
                {catLoading ? (
                  <div className="p-3 space-y-1.5">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="shimmer h-8 rounded-xl" />
                    ))}
                  </div>
                ) : (
                  <ul className="p-2 space-y-0.5">
                    {leafCategories.map((cat) => (
                      <li key={cat._id}>
                        <button
                          onClick={() => setSelectedCategoryId(cat._id)}
                          aria-current={selectedCategoryId === cat._id ? "true" : undefined}
                          className={`w-full text-left px-3 py-2 rounded-xl text-sm transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-inset ${
                            selectedCategoryId === cat._id
                              ? "bg-stone-900 text-white font-bold"
                              : "text-stone-600 hover:bg-stone-50 hover:text-stone-900 font-medium"
                          }`}
                          style={{ paddingLeft: `${12 + cat.depth * 12}px` }}
                        >
                          {cat.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </nav>
            </div>
          </aside>

          {/* ── Mobile Category Accordion ─────────────────────────────────── */}
          <div className="md:hidden w-full fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-stone-100 shadow-lg px-4 py-3">
            <button
              onClick={() => setMobileCatOpen(!mobileCatOpen)}
              aria-expanded={mobileCatOpen}
              aria-controls="mobile-cat-menu"
              className="w-full flex items-center justify-between text-sm font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 rounded-lg px-1"
            >
              <span>{selectedCatName || "Select Category"}</span>
              <span className={`transition-transform ${mobileCatOpen ? "rotate-180" : ""}`}>
                <Icon.ChevronDown />
              </span>
            </button>
            {mobileCatOpen && (
              <nav id="mobile-cat-menu" aria-label="Mobile category navigation">
                <ul className="mt-2 max-h-48 overflow-y-auto space-y-0.5">
                  {leafCategories.map((cat) => (
                    <li key={cat._id}>
                      <button
                        onClick={() => { setSelectedCategoryId(cat._id); setMobileCatOpen(false); }}
                        aria-current={selectedCategoryId === cat._id ? "true" : undefined}
                        className={`w-full text-left px-3 py-2 rounded-xl text-sm ${
                          selectedCategoryId === cat._id
                            ? "bg-stone-900 text-white font-bold"
                            : "text-stone-600 hover:bg-stone-50"
                        }`}
                      >
                        {cat.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>

          {/* ── Products ──────────────────────────────────────────────────── */}
          <main className="flex-1 min-w-0 pb-20 md:pb-0" aria-label="Products" aria-live="polite" aria-busy={loading}>

            {/* Results bar */}
            {!loading && products.length > 0 && (
              <p className="text-xs text-stone-400 font-medium mb-4" aria-live="polite">
                {products.length} product{products.length !== 1 ? "s" : ""} in <strong className="text-stone-700">{selectedCatName}</strong>
              </p>
            )}

            {loading ? (
              viewMode === "grid" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" aria-label="Loading products">
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-stone-100 overflow-hidden">
                      <div className="aspect-square shimmer" />
                      <div className="p-3.5 space-y-2">
                        <div className="shimmer h-3 rounded w-4/5" />
                        <div className="shimmer h-3 rounded w-3/5" />
                        <div className="shimmer h-5 rounded w-2/5" />
                        <div className="shimmer h-9 rounded-xl" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex gap-4 bg-white rounded-2xl border border-stone-100 p-3">
                      <div className="shimmer w-20 h-20 rounded-xl flex-shrink-0" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="shimmer h-3 rounded w-3/4" />
                        <div className="shimmer h-5 rounded w-1/4" />
                      </div>
                      <div className="shimmer w-24 h-10 rounded-xl flex-shrink-0 self-center" />
                    </div>
                  ))}
                </div>
              )
            ) : products.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-24 bg-white rounded-2xl border border-stone-100 text-center"
                role="status"
                aria-label="No products available"
              >
                <div className="w-16 h-16 bg-stone-100 rounded-2xl flex items-center justify-center mb-4" aria-hidden="true">
                  <Icon.Package />
                </div>
                <h2 className="text-lg font-bold text-stone-900 mb-1">No products here yet</h2>
                <p className="text-stone-400 text-sm max-w-xs">
                  This vendor hasn't listed any products in this category. Try another one.
                </p>
              </div>
            ) : viewMode === "grid" ? (
              <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" role="list">
                {products.map((product) => (
                  <li key={product._id} role="listitem">
                    <ProductCard
                      product={product}
                      onAddToCart={handleAddToCart}
                      isAdding={addingToCartId === product._id}
                      onNavigate={(id) => navigate(`/product/${id}`)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-3" role="list">
                {products.map((product) => (
                  <li key={product._id} role="listitem">
                    <ProductRow
                      product={product}
                      onAddToCart={handleAddToCart}
                      isAdding={addingToCartId === product._id}
                      onNavigate={(id) => navigate(`/product/${id}`)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </main>
        </div>
      </div>
    </>
  );
};