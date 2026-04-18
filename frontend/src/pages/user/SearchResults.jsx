import { useEffect, useState, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { marketplaceAPI, categoryAPI, locationAPI } from "../../services/apis/index";
import ProductCard from "../../components/product/ProductCard";

function SkeletonCard() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-square w-full" />
      <div className="p-4 space-y-2">
        <div className="skeleton h-3 w-1/3 rounded" />
        <div className="skeleton h-4 w-3/4 rounded" />
        <div className="skeleton h-9 w-full rounded-xl mt-3" />
      </div>
    </div>
  );
}

function VendorSkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 animate-pulse">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-xl bg-gray-100 flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-gray-100 rounded w-3/4" />
          <div className="h-3 bg-gray-100 rounded w-1/2" />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 mb-3">
        {[1,2,3,4].map(i => <div key={i} className="aspect-square bg-gray-100 rounded-lg" />)}
      </div>
      <div className="h-8 bg-gray-100 rounded-xl" />
    </div>
  );
}

/* ── Vendor Card (used in Vendors tab) ───────────────────────────────────── */
function VendorCard({ vendor }) {
  const navigate = useNavigate();
  const speed = vendor.deliverySpeedScore ?? 5;
  const scoreColor = speed >= 8 ? "text-green-600" : speed >= 5 ? "text-amber-600" : "text-red-500";

  return (
    <div
      onClick={() => navigate(`/vendor/${vendor._id}`)}
      className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all cursor-pointer overflow-hidden group ${
        vendor.isFastestDelivery ? "border-amber-300 ring-1 ring-amber-200" : "border-gray-100"
      }`}
    >
      {vendor.isFastestDelivery && (
        <div className="bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1.5">
          <span className="text-xs font-bold text-white tracking-wide">⚡ FASTEST DELIVERY</span>
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center font-bold text-lg flex-shrink-0 group-hover:scale-105 transition-transform">
            {vendor.shopName?.[0]?.toUpperCase() || "V"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-ink-900 truncate leading-snug">{vendor.shopName}</p>
            <p className="text-xs text-ink-400 truncate">{vendor.businessType}</p>
            {(vendor.area || vendor.city) && (
              <p className="text-xs text-ink-400 truncate">📍 {[vendor.area, vendor.city].filter(Boolean).join(", ")}</p>
            )}
          </div>
        </div>

        {/* Sample product images */}
        {vendor.sampleImages?.length > 0 && (
          <div className="grid grid-cols-4 gap-1 mb-3 rounded-xl overflow-hidden">
            {vendor.sampleImages.slice(0, 4).map((img, i) => (
              <div key={i} className="aspect-square bg-gray-100 overflow-hidden">
                <img src={img} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              </div>
            ))}
            {Array.from({ length: Math.max(0, 4 - (vendor.sampleImages?.length || 0)) }).map((_, i) => (
              <div key={`e${i}`} className="aspect-square bg-gray-50 flex items-center justify-center text-gray-300 text-lg">📦</div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-xs mb-3">
          <span className="text-ink-500">
            <strong className="text-ink-800">{vendor.matchingProductCount}</strong> matching product{vendor.matchingProductCount !== 1 ? "s" : ""}
          </span>
          {vendor.priceRange && (
            <span className="text-ink-500">
              ₹{vendor.priceRange.min?.toLocaleString("en-IN")}
              {vendor.priceRange.min !== vendor.priceRange.max && ` – ₹${vendor.priceRange.max?.toLocaleString("en-IN")}`}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
            vendor.isFastestDelivery ? "bg-amber-50 text-amber-700 border-amber-200"
            : speed >= 7 ? "bg-green-50 text-green-700 border-green-200"
            : "bg-gray-50 text-gray-600 border-gray-200"
          }`}>
            {vendor.deliveryLabel}
          </span>
          <div className="flex items-center gap-1.5">
            <span className={`text-xs font-bold ${scoreColor}`}>{speed}/10</span>
            <span className="text-xs text-ink-400">speed</span>
          </div>
        </div>

        {vendor.freeDeliveryDistanceKm > 0 && (
          <p className="text-xs text-green-600 font-medium mt-2">✓ Free delivery up to {vendor.freeDeliveryDistanceKm} km</p>
        )}
      </div>

      <div className="px-4 pb-4">
        <div className="w-full text-center text-xs font-semibold text-brand-600 bg-brand-50 border border-brand-200 rounded-xl py-2 transition-colors group-hover:bg-brand-100">
          View Shop →
        </div>
      </div>
    </div>
  );
}

/* ── Nearby Vendor Card ──────────────────────────────────────────────────── */
function NearbyVendorCard({ vendor }) {
  const navigate = useNavigate();
  const distLabel = !vendor.distanceKm ? "—"
    : vendor.distanceKm < 1 ? `${(vendor.distanceKm * 1000).toFixed(0)}m`
    : `${vendor.distanceKm.toFixed(1)} km`;

  return (
    <div
      onClick={() => navigate(`/vendor/${vendor._id}`)}
      className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all cursor-pointer overflow-hidden group ${
        vendor.isFastestDelivery ? "border-amber-300 ring-1 ring-amber-200" : "border-gray-100"
      }`}
    >
      {vendor.isFastestDelivery && (
        <div className="bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1.5">
          <span className="text-xs font-bold text-white tracking-wide">⚡ FASTEST DELIVERY</span>
        </div>
      )}
      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          <div className="relative flex-shrink-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center font-bold text-lg group-hover:scale-105 transition-transform">
              {vendor.shopName?.[0]?.toUpperCase() || "V"}
            </div>
            <span className="absolute -bottom-1 -right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">
              {distLabel}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-ink-900 truncate">{vendor.shopName}</p>
            <p className="text-xs text-ink-400 truncate">{vendor.businessType}</p>
            {(vendor.area || vendor.city) && (
              <p className="text-xs text-ink-400 truncate">📍 {[vendor.area, vendor.city].filter(Boolean).join(", ")}</p>
            )}
          </div>
        </div>

        {vendor.sampleImages?.length > 0 && (
          <div className="grid grid-cols-4 gap-1 mb-3 rounded-xl overflow-hidden">
            {vendor.sampleImages.slice(0, 4).map((img, i) => (
              <div key={i} className="aspect-square bg-gray-100 overflow-hidden">
                <img src={img} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              </div>
            ))}
            {Array.from({ length: Math.max(0, 4 - (vendor.sampleImages?.length || 0)) }).map((_, i) => (
              <div key={`e${i}`} className="aspect-square bg-gray-50 flex items-center justify-center text-gray-300 text-lg">📦</div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-ink-500"><strong className="text-ink-800">{vendor.matchingProductCount}</strong> matching</span>
          {vendor.priceRange && (
            <span className="text-ink-500">₹{vendor.priceRange.min?.toLocaleString("en-IN")}
              {vendor.priceRange.min !== vendor.priceRange.max && `–₹${vendor.priceRange.max?.toLocaleString("en-IN")}`}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
            vendor.isFastestDelivery ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-gray-50 text-gray-600 border-gray-200"
          }`}>{vendor.deliveryLabel}</span>
          {vendor.deliveryCharge === 0
            ? <span className="text-xs text-green-600 font-medium">✓ Free delivery</span>
            : vendor.deliveryCharge > 0
            ? <span className="text-xs text-gray-500">₹{vendor.deliveryCharge.toFixed(0)} delivery</span>
            : null}
        </div>
      </div>
      <div className="px-4 pb-4">
        <div className="w-full text-center text-xs font-semibold text-brand-600 bg-brand-50 border border-brand-200 rounded-xl py-2 transition-colors group-hover:bg-brand-100">
          View Shop →
        </div>
      </div>
    </div>
  );
}

/* ── Vendors Tab Section ─────────────────────────────────────────────────── */
function VendorSearchSection({ q }) {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalVendors, setTotalVendors] = useState(0);

  useEffect(() => {
    if (!q) return;
    setLoading(true);
    marketplaceAPI.searchVendors({ q, page, limit: 20 })
      .then((res) => {
        const d = res.data?.data;
        setVendors(d?.vendors || []);
        setTotalVendors(d?.pagination?.totalVendors || 0);
        setTotalPages(d?.pagination?.totalPages || 1);
      })
      .catch(() => setVendors([]))
      .finally(() => setLoading(false));
  }, [q, page]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => <VendorSkeletonCard key={i} />)}
      </div>
    );
  }

  if (vendors.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-4">🏪</div>
        <h3 className="font-display font-semibold text-ink-900 text-lg">No vendors found for "{q}"</h3>
        <p className="text-ink-500 text-sm mt-2">Try a different search term or browse the marketplace</p>
      </div>
    );
  }

  return (
    <>
      <p className="text-sm text-gray-500 mb-4">
        <strong className="text-gray-800">{totalVendors}</strong> vendor{totalVendors !== 1 ? "s" : ""} selling <strong>"{q}"</strong>
        {" — "}<span className="text-amber-600 font-medium">⚡ fastest delivery first</span>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {vendors.map((v) => <VendorCard key={v._id} vendor={v} />)}
      </div>
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-10">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">← Prev</button>
          <span className="text-sm text-ink-600 font-medium px-3">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">Next →</button>
        </div>
      )}
    </>
  );
}

/* ── Nearby Vendors Section ──────────────────────────────────────────────── */
const RADIUS_OPTIONS = [5, 10, 20, 50];

function NearbyVendorSearchSection({ q }) {
  const [userLocation, setUserLocation] = useState(null);
  const [radius, setRadius] = useState(10);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("buyerLocation");
    if (saved) { try { setUserLocation(JSON.parse(saved)); } catch {} }
  }, []);

  useEffect(() => {
    if (!userLocation) return;
    fetchNearbyVendors();
  }, [userLocation, radius, q]);

  const fetchNearbyVendors = async () => {
    setLoading(true);
    setError("");
    try {
      // Fetch: all vendors matching the search term + all nearby products (for distance data)
      const [vendorRes, nearbyRes] = await Promise.allSettled([
        marketplaceAPI.searchVendors({ q: q || "", page: 1, limit: 100 }),
        locationAPI.getNearbyProducts({
          lat: userLocation.lat,
          lng: userLocation.lng,
          radius,
          limit: 200,
          q: q || undefined,
          saleType: "B2C",
        }),
      ]);

      const nearbyProducts = nearbyRes.status === "fulfilled"
        ? (nearbyRes.value.data?.data?.products || []) : [];

      // Build shopName → {distanceKm, deliveryCharge} from nearby products
      const nearbyInfoMap = {};
      nearbyProducts.forEach((p) => {
        const name = p.deliveryInfo?.shopName;
        if (name && !nearbyInfoMap[name]) {
          nearbyInfoMap[name] = {
            distanceKm: p.distanceKm,
            deliveryCharge: p.deliveryInfo?.deliveryCharge ?? null,
          };
        }
      });

      const nearbyShopNames = new Set(Object.keys(nearbyInfoMap));

      if (vendorRes.status === "fulfilled") {
        const allVendors = vendorRes.value.data?.data?.vendors || [];
        // Only keep vendors whose shopName appears in nearby products
        const filtered = allVendors
          .filter((v) => nearbyShopNames.size === 0 || nearbyShopNames.has(v.shopName))
          .map((v) => ({
            ...v,
            distanceKm: nearbyInfoMap[v.shopName]?.distanceKm ?? null,
            deliveryCharge: nearbyInfoMap[v.shopName]?.deliveryCharge ?? null,
          }))
          .sort((a, b) => {
            // isFastestDelivery first, then by distance
            if (b.isFastestDelivery !== a.isFastestDelivery)
              return (b.isFastestDelivery ? 1 : 0) - (a.isFastestDelivery ? 1 : 0);
            return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
          });
        setVendors(filtered);
      }
    } catch {
      setError("Failed to load nearby vendors.");
    } finally {
      setLoading(false);
    }
  };

  const saveLocation = (loc) => {
    setUserLocation(loc);
    sessionStorage.setItem("buyerLocation", JSON.stringify(loc));
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) { alert("Your browser doesn't support location detection."); return; }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const res = await locationAPI.reverseGeocode(lat, lng);
          const data = res.data?.data;
          saveLocation({ lat, lng, label: [data?.area, data?.city].filter(Boolean).join(", ") || "My Location" });
        } catch { saveLocation({ lat, lng, label: "My Location" }); }
        finally { setGpsLoading(false); }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) alert("Location access denied. Click the 🔒 lock icon → Set Location → Allow → Reload.");
        else alert("Could not get your location. Please pick manually.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  return (
    <div className="w-full">
      {/* Location bar */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5 flex-wrap">
              <span>📍</span>
              {userLocation ? (
                <>Showing vendors near <span className="font-semibold text-black">{userLocation.label}</span>
                  {q && <span className="text-brand-600"> selling <strong>"{q}"</strong></span>}
                </>
              ) : "Share your location to see nearby vendors"}
            </p>
            {!userLocation && (
              <p className="text-xs text-gray-400 mt-0.5">We'll show shops near you that carry this product</p>
            )}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button onClick={handleUseGPS} disabled={gpsLoading}
              className="flex items-center gap-1.5 text-xs font-medium border border-gray-300 bg-gray-50 hover:bg-gray-100 px-3 py-2 rounded-xl transition disabled:opacity-50">
              {gpsLoading ? "⌛" : "🎯"} {gpsLoading ? "Detecting..." : "GPS"}
            </button>
            <button onClick={() => {
              const loc = prompt("Enter latitude,longitude (e.g. 23.0225,72.5714)");
              if (!loc) return;
              const [lat, lng] = loc.split(",").map(Number);
              if (!isNaN(lat) && !isNaN(lng)) saveLocation({ lat, lng, label: "Custom Location" });
            }} className="flex items-center gap-1.5 text-xs font-medium bg-black text-white hover:bg-gray-900 px-3 py-2 rounded-xl transition">
              🗺️ {userLocation ? "Change" : "Set Location"}
            </button>
          </div>
        </div>

        {userLocation && (
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 flex-wrap">
            <span className="text-xs text-gray-500 font-medium">Radius:</span>
            <div className="flex gap-1">
              {RADIUS_OPTIONS.map((r) => (
                <button key={r} onClick={() => setRadius(r)}
                  className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition ${
                    radius === r ? "bg-black text-white border-black" : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                  }`}>{r} km</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      {!userLocation ? (
        <div className="text-center py-20 text-gray-400">
          <div className="text-5xl mb-3">🗺️</div>
          <p className="text-base font-medium text-gray-600">No location selected</p>
          <p className="text-sm mt-1">Use GPS or set your location manually</p>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <VendorSkeletonCard key={i} />)}
        </div>
      ) : error ? (
        <div className="text-center py-12 text-red-500 text-sm">{error}</div>
      ) : vendors.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <div className="text-5xl mb-3">🏪</div>
          <p className="text-base font-medium text-gray-600">
            No vendors{q ? ` selling "${q}"` : ""} found within {radius} km
          </p>
          <p className="text-sm mt-1">Try a larger radius or change your location</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-4">
            <strong className="text-gray-800">{vendors.length}</strong> vendor{vendors.length !== 1 ? "s" : ""} within {radius} km
            {q && <> selling <strong>"{q}"</strong></>}
            {" — "}<span className="text-amber-600 font-medium">⚡ fastest delivery first</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {vendors.map((v) => <NearbyVendorCard key={v._id} vendor={v} />)}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function SearchResults() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const q = searchParams.get("q") || "";
  const urlCategoryId = searchParams.get("categoryId") || "";

  const [activeTab, setActiveTab] = useState("products");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [sort, setSort] = useState("newest");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [inputQ, setInputQ] = useState(q);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(urlCategoryId);
  const [vendorCount, setVendorCount] = useState(null);

  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const suggestionDebounceRef = useRef(null);
  const searchInputRef = useRef(null);
  const suggestionsRef = useRef(null);

  useEffect(() => {
    categoryAPI.getAll().then((r) => {
      const flat = [];
      const flatten = (nodes) => nodes.forEach((n) => { flat.push(n); if (n.children?.length) flatten(n.children); });
      flatten(r.data?.data || []);
      setCategories(flat);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    setInputQ(q); setPage(1); setActiveTab("products");
    setSelectedCategory(urlCategoryId); setVendorCount(null);
  }, [q, urlCategoryId]);

  // Fetch product results
  useEffect(() => {
    if (!q) return;
    setLoading(true);
    const params = { q, limit: 20, sort, page, saleType: "B2C" };
    if (priceMin) params.price_min = priceMin;
    if (priceMax) params.price_max = priceMax;
    if (selectedCategory) params.categoryId = selectedCategory;
    marketplaceAPI.searchProducts(params)
      .then((res) => {
        const d = res.data?.data;
        setProducts(d?.products || []);
        setTotal(d?.pagination?.totalProducts || 0);
        setTotalPages(d?.pagination?.totalPages || 1);
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [q, sort, page, priceMin, priceMax, selectedCategory]);

  // Pre-fetch vendor count for tab badge
  useEffect(() => {
    if (!q) return;
    setVendorCount(null);
    marketplaceAPI.searchVendors({ q, page: 1, limit: 1 })
      .then((res) => setVendorCount(res.data?.data?.pagination?.totalVendors || 0))
      .catch(() => setVendorCount(0));
  }, [q]);

  // Debounced suggestions
  useEffect(() => {
    if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current);
    if (!inputQ || inputQ.trim().length < 2) { setSuggestions([]); setShowSuggestions(false); return; }
    suggestionDebounceRef.current = setTimeout(async () => {
      setSuggestionLoading(true);
      try {
        const res = await marketplaceAPI.getSearchSuggestions(inputQ.trim());
        const data = res.data?.data || [];
        setSuggestions(data); setShowSuggestions(data.length > 0);
      } catch { setSuggestions([]); }
      finally { setSuggestionLoading(false); }
    }, 250);
  }, [inputQ]);

  useEffect(() => {
    const handler = (e) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target) &&
          searchInputRef.current && !searchInputRef.current.contains(e.target))
        setShowSuggestions(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!inputQ.trim()) return;
    setShowSuggestions(false);
    navigate(`/search?q=${encodeURIComponent(inputQ.trim())}`);
  };

  const handleSuggestionClick = (s) => {
    setShowSuggestions(false);
    if (s.type === "category" && s.categoryId)
      navigate(`/search?q=${encodeURIComponent(s.label)}&categoryId=${s.categoryId}`);
    else navigate(`/search?q=${encodeURIComponent(s.label)}`);
  };

  const TABS = [
    { key: "products", label: "Products", icon: "🔍", count: total },
    { key: "vendors",  label: "Vendors",  icon: "🏪", count: vendorCount, badge: "⚡" },
    { key: "nearby",   label: "Nearby",   icon: "📍", count: null },
  ];

  return (
    <div className="min-h-screen bg-sand-50">
      {/* Sticky header */}
      <div className="bg-white border-b border-ink-100 sticky top-[68px] z-30">
        <div className="container-app py-4">
          <form onSubmit={handleSearch} className="flex gap-3 items-center flex-wrap">
            <div className="relative flex-1 min-w-[240px]">
              <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input ref={searchInputRef} type="text" value={inputQ}
                onChange={(e) => setInputQ(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                placeholder="Search products, vendors or categories..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400 transition-all"
                autoComplete="off" />
              {showSuggestions && (
                <div ref={suggestionsRef} className="absolute top-full left-0 right-0 mt-1 bg-white border border-ink-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  {suggestionLoading ? (
                    <div className="px-4 py-3 text-sm text-ink-400">Searching...</div>
                  ) : suggestions.map((s, i) => (
                    <button key={i} type="button" onMouseDown={() => handleSuggestionClick(s)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:bg-sand-50 transition-colors border-b border-ink-50 last:border-0">
                      {s.type === "category" ? (
                        <>
                          <span className="text-brand-600 text-xs bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-full font-medium flex-shrink-0">
                            {s.isLeaf ? "Category" : "Section"}
                          </span>
                          <span className="text-ink-800 font-medium">{s.label}</span>
                        </>
                      ) : (
                        <>
                          <svg className="text-ink-400 flex-shrink-0" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                          </svg>
                          <span className="text-ink-700">{s.label}</span>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="submit" className="btn-primary px-5 py-2.5 text-sm flex-shrink-0">Search</button>

            {activeTab === "products" && (
              <>
                <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}
                  className="px-3 py-2.5 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400 cursor-pointer">
                  <option value="newest">Newest</option>
                  <option value="price_low_high">Price: Low → High</option>
                  <option value="price_high_low">Price: High → Low</option>
                </select>

                {categories.length > 0 && (
                  <select value={selectedCategory} onChange={(e) => { setSelectedCategory(e.target.value); setPage(1); }}
                    className="px-3 py-2.5 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400 cursor-pointer">
                    <option value="">All Categories</option>
                    {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                )}

                <div className="flex items-center gap-2">
                  <input type="number" placeholder="Min ₹" value={priceMin}
                    onChange={(e) => setPriceMin(e.target.value)} onBlur={() => setPage(1)}
                    className="w-24 px-3 py-2.5 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400" />
                  <span className="text-ink-400 text-sm">–</span>
                  <input type="number" placeholder="Max ₹" value={priceMax}
                    onChange={(e) => setPriceMax(e.target.value)} onBlur={() => setPage(1)}
                    className="w-24 px-3 py-2.5 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400" />
                  {(priceMin || priceMax) && (
                    <button type="button" onClick={() => { setPriceMin(""); setPriceMax(""); setPage(1); }}
                      className="text-xs text-ink-400 hover:text-red-500 transition-colors">✕ Clear</button>
                  )}
                </div>
              </>
            )}
          </form>

          {!loading && q && activeTab === "products" && (
            <p className="text-xs text-ink-500 mt-2">
              {total > 0 ? <><strong>{total.toLocaleString()}</strong> results for</> : "No results for"}{" "}
              <strong>"{q}"</strong>
            </p>
          )}
        </div>
      </div>

      <div className="container-app py-8">
        {!q ? (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">🔍</div>
            <h2 className="text-2xl font-display font-bold text-ink-900">What are you looking for?</h2>
            <p className="text-ink-500 text-sm mt-2">Search by product name, vendor, or category</p>
            <div className="flex flex-wrap justify-center gap-2 mt-6">
              {["Electronics", "Fashion", "Groceries", "Sports", "Books", "Home Decor"].map((s) => (
                <button key={s} onClick={() => navigate(`/search?q=${s}`)}
                  className="px-4 py-2 rounded-xl bg-white border border-ink-200 text-sm text-ink-600 hover:border-brand-400 hover:text-brand-700 transition-all">{s}</button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Tab switcher */}
            <div className="flex items-center gap-1 mb-6 bg-white border border-gray-200 rounded-2xl p-1 w-fit shadow-sm">
              {TABS.map(({ key, label, icon, count, badge }) => (
                <button key={key} onClick={() => setActiveTab(key)}
                  className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium transition ${
                    activeTab === key ? "bg-black text-white shadow" : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                  }`}>
                  {icon} {label}
                  {badge && <span className="text-xs">{badge}</span>}
                  {count != null && count > 0 && (
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${
                      activeTab === key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"
                    }`}>{count}</span>
                  )}
                </button>
              ))}
            </div>

            {/* ── PRODUCTS TAB ── */}
            {activeTab === "products" && (
              <>
                {loading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} />)}
                  </div>
                ) : products.length === 0 ? (
                  <div className="text-center py-20">
                    <div className="w-20 h-20 mx-auto bg-sand-100 rounded-full flex items-center justify-center text-4xl mb-4">😕</div>
                    <h3 className="font-display font-semibold text-ink-900 text-lg">No products found for "{q}"</h3>
                    <p className="text-ink-500 text-sm mt-2 mb-6">Try different keywords, or check which vendors carry this product</p>
                    <div className="flex gap-3 justify-center flex-wrap">
                      <button onClick={() => { setPriceMin(""); setPriceMax(""); setSort("newest"); setSelectedCategory(""); }}
                        className="btn-outline px-5 py-2.5 text-sm">Reset Filters</button>
                      <button onClick={() => setActiveTab("vendors")} className="btn-primary px-5 py-2.5 text-sm">🏪 Find Vendors →</button>
                      <button onClick={() => setActiveTab("nearby")} className="btn-outline px-5 py-2.5 text-sm">📍 Nearby Vendors →</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {products.map((p) => <ProductCard key={p._id} product={p} />)}
                    </div>

                    {/* Vendor upsell banner */}
                    {vendorCount > 0 && (
                      <div className="mt-8 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-4 flex-wrap">
                        <div>
                          <p className="text-sm font-semibold text-amber-900">
                            ⚡ {vendorCount} vendor{vendorCount !== 1 ? "s" : ""} sell "{q}"
                          </p>
                          <p className="text-xs text-amber-700 mt-0.5">Compare shops — fastest delivery first</p>
                        </div>
                        <button onClick={() => setActiveTab("vendors")}
                          className="text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-xl transition flex-shrink-0">
                          See All Vendors →
                        </button>
                      </div>
                    )}

                    {totalPages > 1 && (
                      <div className="flex justify-center items-center gap-2 mt-10">
                        <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">← Prev</button>
                        <div className="flex gap-1">
                          {Array.from({ length: Math.min(totalPages, 7) }).map((_, i) => {
                            const pg = i + 1;
                            return (
                              <button key={pg} onClick={() => setPage(pg)}
                                className={`w-9 h-9 rounded-xl text-sm font-medium transition-all ${
                                  page === pg ? "bg-brand-600 text-white" : "bg-white border border-ink-200 text-ink-600 hover:border-brand-300"
                                }`}>{pg}</button>
                            );
                          })}
                        </div>
                        <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">Next →</button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* ── VENDORS TAB ── */}
            {activeTab === "vendors" && <VendorSearchSection q={q} />}

            {/* ── NEARBY TAB ── */}
            {activeTab === "nearby" && <NearbyVendorSearchSection q={q} />}
          </>
        )}
      </div>
    </div>
  );
};