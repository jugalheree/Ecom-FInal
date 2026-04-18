import { useEffect, useState } from "react";
import { ratingAPI, orderAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import Pagination from "../../components/ui/Pagination";
import { reviewSchema, validateWithCache } from "../../lib/validators";

const PAGE_SIZE = 10;

function Stars({ value, onChange, size = "md" }) {
  const [hover, setHover] = useState(0);
  const px = size === "lg" ? 28 : size === "sm" ? 13 : 18;
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map((star) => (
        <button key={star} type="button"
          onClick={() => onChange?.(star)}
          onMouseEnter={() => onChange && setHover(star)}
          onMouseLeave={() => onChange && setHover(0)}
          className={onChange ? "cursor-pointer transition-transform hover:scale-110" : "cursor-default"}>
          <svg width={px} height={px} viewBox="0 0 24 24"
            fill={star <= (hover || value) ? "#ff7d07" : "#e2e2e8"} stroke="none">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>
      ))}
    </div>
  );
}

function RatingCard({ r }) {
  const [expanded, setExpanded] = useState(false);

  // Resolved names from populated fields
  const productName = r.productId?.title || null;
  const vendorName  = r.vendorId?.shopName || null;

  // Subtitle shown under the badge
  const subtitle = r.targetType === "PRODUCT"
    ? (productName ? `📦 ${productName}` : "📦 Product")
    : r.targetType === "VENDOR"
    ? (vendorName  ? `🏪 ${vendorName}`  : "🏪 Vendor")
    : "👤 Buyer";

  const date = r.createdAt
    ? new Date(r.createdAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" })
    : "";

  return (
    <div
      className="card p-5 hover:shadow-md transition-all cursor-pointer select-none"
      onClick={() => setExpanded((v) => !v)}
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-lg flex-shrink-0">
          {r.targetType === "PRODUCT" ? "📦" : r.targetType === "VENDOR" ? "🏪" : "👤"}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Stars value={r.stars} size="sm" />
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-ink-100 text-ink-600">{r.targetType}</span>
            {r.reviewerName && <span className="text-xs text-ink-500 font-medium">{r.reviewerName}</span>}
            <span className="text-xs text-ink-400 ml-auto">{date}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              className={`text-ink-300 transition-transform ${expanded ? "rotate-180" : ""}`}>
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </div>
          {/* Always show the name (product / vendor store) */}
          <p className="text-xs font-semibold text-ink-600 truncate">{subtitle}</p>
          {/* Short preview when collapsed */}
          {!expanded && r.review && (
            <p className="text-xs text-ink-400 mt-1 truncate">{r.review}</p>
          )}
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="mt-4 pt-4 border-t border-ink-100 space-y-3">
          <div className="flex items-center gap-4 text-sm text-ink-700">
            <span className="font-semibold">{subtitle}</span>
            <span className="text-ink-300">·</span>
            <span>{r.stars} / 5 ⭐</span>
            <span className="text-ink-300">·</span>
            <span className="text-xs text-ink-400">{date}</span>
          </div>
          {r.review ? (
            <p className="text-sm text-ink-700 leading-relaxed bg-ink-50 rounded-xl px-4 py-3">{r.review}</p>
          ) : (
            <p className="text-sm text-ink-400 italic">No written review.</p>
          )}
        </div>
      )}
    </div>
  );
}

function RatingForm({ onDone }) {
  const showToast = useToastStore((s) => s.showToast);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [targetType, setTargetType] = useState("VENDOR");
  const [selectedItem, setSelectedItem] = useState(null);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    orderAPI.getMyOrders({ limit: 100 })
      .then((r) => {
        const all = r.data?.data?.orders || [];
        setOrders(all.filter((o) => ["DELIVERED", "COMPLETED", "RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(o.orderStatus)));
      })
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
  }, []);

  const handleSubmit = async () => {
    const validation = validateWithCache(reviewSchema, { stars, review });
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    if (!selectedOrder) { showToast({ message: "Please select an order", type: "error" }); return; }
    setFieldErrors({});
    const payload = { targetType, stars, review, orderId: selectedOrder._id };
    if (targetType === "PRODUCT" && selectedItem) payload.productId = selectedItem;
    if (targetType === "VENDOR") {
      const vid = selectedOrder.vendorId?._id || selectedOrder.vendorId || selectedItem;
      if (vid) payload.vendorId = vid;
    }
    setSubmitting(true);
    try {
      await ratingAPI.submit(payload);
      showToast({ message: "Review submitted! Thank you.", type: "success" });
      onDone();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to submit review", type: "error" });
    } finally { setSubmitting(false); }
  };

  if (loadingOrders) return (
    <div className="card p-6 mb-6 border-2 border-brand-200 bg-brand-50">
      <div className="flex items-center gap-3 py-4">
        <div className="w-5 h-5 border-2 border-brand-300 border-t-brand-600 rounded-full animate-spin" />
        <span className="text-sm text-ink-500">Loading your orders…</span>
      </div>
    </div>
  );

  if (orders.length === 0) return (
    <div className="card p-6 mb-6 border-2 border-brand-200 bg-brand-50">
      <div className="text-center py-4">
        <div className="text-3xl mb-2">📦</div>
        <p className="font-semibold text-ink-700 text-sm">No delivered orders yet</p>
        <p className="text-xs text-ink-400 mt-1">You can leave a review once an order is delivered.</p>
      </div>
    </div>
  );

  return (
    <div className="card p-6 mb-6 border-2 border-brand-200 bg-gradient-to-br from-brand-50 to-white">
      <h2 className="font-display font-bold text-ink-900 text-lg mb-5 flex items-center gap-2">
        <span className="w-7 h-7 bg-brand-100 text-brand-700 rounded-full text-sm flex items-center justify-center font-bold">✍️</span>
        Leave a Review
      </h2>
      <div className="space-y-5">
        {/* Order picker */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-ink-500 mb-2">Select Order</label>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {orders.map((o) => {
              const productNames = (o.items || [])
                .map(item => item.productId?.title || item.name)
                .filter(Boolean);
              const displayNames = productNames.length > 2
                ? productNames.slice(0, 2).join(", ") + ` +${productNames.length - 2} more`
                : productNames.join(", ") || "Order items";
              const orderDate = o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" }) : "";
              const isSelected = selectedOrder?._id === o._id;
              return (
                <label key={o._id} className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${isSelected ? "border-brand-500 bg-brand-50 shadow-sm" : "border-ink-200 bg-white hover:border-ink-300 hover:bg-ink-50"}`}>
                  <input type="radio" name="order" className="sr-only"
                    checked={isSelected}
                    onChange={() => { setSelectedOrder(o); setSelectedItem(null); }} />
                  {/* Selection indicator */}
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${isSelected ? "border-brand-500 bg-brand-500" : "border-ink-300 bg-white"}`}>
                    {isSelected && <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                  </div>
                  <div className="flex-1 min-w-0">
                    {/* Product names — the most important thing */}
                    <p className="text-sm font-semibold text-ink-900 leading-snug">{displayNames}</p>
                    {/* Secondary: date · amount · order ref */}
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs text-ink-500">{orderDate}</span>
                      {o.totalAmount && (
                        <>
                          <span className="text-ink-200">·</span>
                          <span className="text-xs font-semibold text-ink-600">₹{o.totalAmount?.toLocaleString()}</span>
                        </>
                      )}
                      <span className="text-ink-200">·</span>
                      <span className="text-[10px] text-ink-400 font-mono"># {o.orderNumber || o._id?.slice(-8)?.toUpperCase()}</span>
                    </div>
                    {/* Item count badge */}
                    {(o.items?.length || 0) > 1 && (
                      <span className="inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-ink-100 text-ink-500">
                        {o.items.length} items
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Target type */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-ink-500 mb-2">What are you rating?</label>
          <div className="flex gap-2">
            {["VENDOR", "PRODUCT"].map((t) => (
              <button key={t} type="button"
                onClick={() => { setTargetType(t); setSelectedItem(null); }}
                className={`flex-1 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all ${targetType === t ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-ink-300"}`}>
                {t === "VENDOR" ? "🏪 Vendor" : "📦 Product"}
              </button>
            ))}
          </div>
        </div>

        {/* Product picker */}
        {targetType === "PRODUCT" && selectedOrder && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-ink-500 mb-2">Select Product</label>
            <div className="space-y-2">
              {(selectedOrder.items || []).map((item, idx) => {
                const pid = item.productId?._id || item.productId;
                const name = item.productId?.title || item.name || `Product ${idx + 1}`;
                return (
                  <label key={pid || idx} className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${selectedItem === pid ? "border-brand-500 bg-brand-50" : "border-ink-200 bg-white hover:border-ink-300"}`}>
                    <input type="radio" name="product" className="sr-only"
                      checked={selectedItem === pid} onChange={() => setSelectedItem(pid)} />
                    <span className="text-lg">📦</span>
                    <span className="text-sm font-medium text-ink-800 flex-1 truncate">{name}</span>
                    {selectedItem === pid && <span className="text-brand-500">✓</span>}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Stars */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-ink-500 mb-3">Your Rating</label>
          <div className="flex items-center gap-3">
            <Stars value={stars} onChange={(value) => { setStars(value); setFieldErrors((prev) => ({ ...prev, stars: undefined })); }} size="lg" />
            {stars > 0 && (
              <span className="text-sm font-semibold text-ink-500">
                {["","Poor","Fair","Good","Very Good","Excellent"][stars]}
              </span>
            )}
            {fieldErrors.stars && <span className="text-xs text-red-500">{fieldErrors.stars[0]}</span>}
          </div>
        </div>

        {/* Review text */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-ink-500 mb-2">Review</label>
          <textarea value={review} onChange={(e) => { setReview(e.target.value); setFieldErrors((prev) => ({ ...prev, review: undefined })); }}
            placeholder="Share your experience with this order…"
            rows={3} className="input-base resize-none" />
          <p className="text-xs text-ink-400 mt-1">{review.length}/500 characters</p>
          {fieldErrors.review && <p className="text-xs text-red-500 mt-1">{fieldErrors.review[0]}</p>}
        </div>

        <button type="button" onClick={handleSubmit}
          disabled={submitting || !stars || !review.trim() || !selectedOrder}
          className="btn-primary w-full py-3 text-sm disabled:opacity-50">
          {submitting ? (
            <span className="flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Submitting…
            </span>
          ) : "Submit Review"}
        </button>
      </div>
    </div>
  );
}

export default function RatingCenter() {
  const [given, setGiven] = useState([]);
  const [received, setReceived] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("given");
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(1);

  const fetchRatings = () => {
    ratingAPI.getMyRatings()
      .then((r) => {
        setGiven(r.data?.data?.given || []);
        setReceived(r.data?.data?.received || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRatings(); }, []);

  const handleDone = () => {
    setShowForm(false);
    setLoading(true);
    setPage(1);
    fetchRatings();
  };

  const list = tab === "given" ? given : received;
  const paginatedList = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-3xl">

        {/* Header */}
        <div className="flex items-start justify-between mb-8 flex-wrap gap-4">
          <div>
            <p className="section-label">Account</p>
            <h1 className="text-3xl font-display font-bold text-ink-900 mt-1">Rating Center</h1>
            <p className="text-ink-500 text-sm mt-1">Manage your ratings and reviews</p>
          </div>
          <button onClick={() => setShowForm((v) => !v)}
            className={`px-5 py-2.5 text-sm rounded-xl font-semibold transition-all ${showForm ? "bg-ink-100 text-ink-700 hover:bg-ink-200" : "btn-primary"}`}>
            {showForm ? "✕ Cancel" : "+ Write Review"}
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: "Reviews Given", value: given.length, icon: "✍️" },
            { label: "Reviews Received", value: received.length, icon: "⭐" },
            { label: "Avg Rating Given", value: given.length > 0 ? (given.reduce((s,r) => s+r.stars, 0)/given.length).toFixed(1) : "—", icon: "📊" },
          ].map((s) => (
            <div key={s.label} className="card p-4 text-center">
              <div className="text-2xl mb-1">{s.icon}</div>
              <p className="text-2xl font-display font-bold text-ink-900">{s.value}</p>
              <p className="text-xs text-ink-500 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Form */}
        {showForm && <RatingForm onDone={handleDone} />}

        {/* Tabs */}
        <div className="flex gap-1 mb-5 bg-white border border-ink-100 rounded-xl p-1 w-fit">
          {[["given","Reviews I Gave"], ["received","Reviews I Received"]].map(([t, label]) => (
            <button key={t} onClick={() => { setTab(t); setPage(1); }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === t ? "bg-brand-600 text-white shadow-sm" : "text-ink-500 hover:text-ink-900"}`}>
              {label}
              <span className={`ml-2 text-xs px-1.5 py-0.5 rounded-full ${tab === t ? "bg-white/20 text-white" : "bg-ink-100 text-ink-400"}`}>
                {t === "given" ? given.length : received.length}
              </span>
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div className="space-y-3">
            {[1,2,3].map((i) => (
              <div key={i} className="card p-5"><div className="skeleton h-16 rounded-xl"/></div>
            ))}
          </div>
        ) : list.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="text-4xl mb-3">⭐</div>
            <p className="font-display font-bold text-ink-900">No {tab} ratings yet</p>
            <p className="text-ink-500 text-sm mt-1 max-w-xs mx-auto">
              {tab === "given"
                ? "After your orders are delivered, you can rate products and vendors here."
                : "Ratings others leave for you appear here."}
            </p>
            {tab === "given" && (
              <button onClick={() => setShowForm(true)} className="btn-primary mt-5 px-6 py-2.5 text-sm">
                Write Your First Review
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-4">
              {paginatedList.map((r) => <RatingCard key={r._id} r={r} />)}
            </div>
            <Pagination
              page={page}
              totalPages={Math.max(1, Math.ceil(list.length / PAGE_SIZE))}
              total={list.length}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
};
