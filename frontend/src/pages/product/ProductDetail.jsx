import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { marketplaceAPI, ratingAPI, scoresAPI } from "../../services/apis/index";
import { useCartStore }     from "../../store/cartStore";
import { useToastStore }    from "../../store/toastStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { useAuthStore }     from "../../store/authStore";
import ProductCard          from "../../components/product/ProductCard";
import ProductScoreBadge    from "../../components/product/ProductScoreBadge";
import Pagination           from "../../components/ui/Pagination";
import { reviewSchema, validateWithCache } from "../../lib/validators";

// ── Star helpers ────────────────────────────────────────────────────────────
function StarDisplay({ value, max = 5, size = "sm" }) {
  const px = size === "lg" ? 22 : size === "sm" ? 13 : 16;
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: max }, (_, i) => i + 1).map((star) => (
        <svg key={star} width={px} height={px} viewBox="0 0 24 24"
          fill={star <= value ? "#f97316" : "#e5e7eb"} stroke="none">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      ))}
    </div>
  );
}

function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const labels = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];
  return (
    <div className="flex items-center gap-1">
      {[1,2,3,4,5].map((star) => (
        <button key={star} type="button"
          onClick={() => onChange(star)}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          className="cursor-pointer transition-transform hover:scale-110">
          <svg width="28" height="28" viewBox="0 0 24 24"
            fill={star <= (hover || value) ? "#f97316" : "#e5e7eb"} stroke="none">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>
      ))}
      {(hover || value) > 0 && (
        <span className="ml-2 text-sm font-semibold text-gray-500">
          {labels[hover || value]}
        </span>
      )}
    </div>
  );
}

// ── Reviews Tab ─────────────────────────────────────────────────────────────
function ProductReviewsTab({ productId }) {
  const user      = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.showToast);
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [stars, setStars]       = useState(0);
  const [review, setReview]     = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 5, total: 0, totalPages: 1 });
  const [fieldErrors, setFieldErrors] = useState({});

  const fetchReviews = () => {
    setLoading(true);
    ratingAPI.getProductRatings(productId, { page, limit: 5 })
      .then((r) => {
        const nextData = r.data?.data || null;
        setData(nextData);
        setPagination(nextData?.pagination || { page: 1, limit: 5, total: 0, totalPages: 1 });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchReviews(); }, [productId, page]);

  const handleSubmit = async () => {
    const validation = validateWithCache(reviewSchema, { stars, review });
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await ratingAPI.submit({
        targetType: "PRODUCT",
        productId,
        orderId: data?.eligibleOrderId,
        stars,
        review,
      });
      showToast({ message: "Review submitted! Thank you.", type: "success" });
      setShowForm(false); setStars(0); setReview("");
      setPage(1);
      fetchReviews();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to submit review", type: "error" });
    } finally { setSubmitting(false); }
  };

  if (loading) return (
    <div className="space-y-3 py-4">
      {[1,2].map(i => <div key={i} className="h-20 rounded-xl bg-gray-100 animate-pulse" />)}
    </div>
  );

  const ratings = data?.ratings || [];
  const stats   = data?.stats   || { avgRating: 0, totalRatings: 0, breakdown: [0,0,0,0,0] };

  return (
    <div className="space-y-6">
      {/* ── Stats bar ───────────────────────────────────────────────────────── */}
      {stats.totalRatings > 0 && (
        <div className="flex items-center gap-6 p-5 bg-orange-50 rounded-2xl border border-orange-100">
          <div className="text-center shrink-0">
            <p className="text-4xl font-bold text-gray-900">{stats.avgRating}</p>
            <StarDisplay value={Math.round(stats.avgRating)} size="sm" />
            <p className="text-xs text-gray-500 mt-1">{stats.totalRatings} review{stats.totalRatings !== 1 ? "s" : ""}</p>
            {/* Contribution to overall score */}
            <div className="mt-2 bg-orange-100 rounded-lg px-2 py-1">
              <p className="text-[10px] text-orange-700 font-semibold">
                Adds {((stats.avgRating / 5) * 3).toFixed(1)}/3 pts to total score
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-1">
            {[5,4,3,2,1].map((star, idx) => {
              const count = stats.breakdown[idx] || 0;
              const pct   = stats.totalRatings > 0 ? Math.round((count / stats.totalRatings) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-3 text-gray-500 text-right">{star}</span>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="#f97316" stroke="none">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                  </svg>
                  <div className="flex-1 h-1.5 rounded-full bg-gray-200 overflow-hidden">
                    <div className="h-full rounded-full bg-orange-400 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-6 text-gray-400">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── CTA ─────────────────────────────────────────────────────────────── */}
      {user && data?.canReview && !showForm && (
        <button onClick={() => setShowForm(true)}
          className="w-full py-3 rounded-xl border-2 border-dashed border-orange-300 text-orange-600 font-semibold text-sm hover:bg-orange-50 transition-colors">
          ✍️ Write a Review
        </button>
      )}
      {user && data?.hasReviewed && (
        <div className="flex items-center gap-2 py-3 px-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm font-medium">
          <span>✅</span> You've already reviewed this product
        </div>
      )}
      {!user && (
        <div className="py-3 px-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-500 text-sm text-center">
          <Link to="/login" className="text-orange-600 font-semibold hover:underline">Sign in</Link> to leave a review
        </div>
      )}

      {/* ── Review form ──────────────────────────────────────────────────────── */}
      {showForm && (
        <div className="bg-orange-50 border-2 border-orange-200 rounded-2xl p-5 space-y-4">
          <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">✍️ Your Review</h3>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 mb-2">Rating (1–5 stars)</label>
            <StarPicker value={stars} onChange={(value) => { setStars(value); setFieldErrors((prev) => ({ ...prev, stars: undefined })); }} />
            {fieldErrors.stars && <p className="text-xs text-red-500 mt-1.5">{fieldErrors.stars[0]}</p>}
            {stars > 0 && (
              <p className="text-[11px] text-orange-600 mt-1.5 font-medium">
                This contributes {((stars / 5) * 3).toFixed(1)} / 3 pts to the product's total score
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-gray-500 mb-2">Review</label>
            <textarea value={review} onChange={(e) => { setReview(e.target.value); setFieldErrors((prev) => ({ ...prev, review: undefined })); }}
              placeholder="Share your experience with this product…"
              rows={3} className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 focus:outline-none focus:border-orange-400 resize-none bg-white" />
            <p className="text-xs text-gray-400 mt-1">{review.length}/500 characters</p>
            {fieldErrors.review && <p className="text-xs text-red-500 mt-1">{fieldErrors.review[0]}</p>}
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowForm(false)}
              className="flex-1 py-2.5 rounded-xl border-2 border-gray-200 text-sm font-semibold text-gray-500 hover:bg-gray-100 transition-colors">
              Cancel
            </button>
            <button type="button" onClick={handleSubmit}
              disabled={submitting || !stars || !review.trim()}
              className="flex-1 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition-colors disabled:opacity-50">
              {submitting ? "Submitting…" : "Submit Review"}
            </button>
          </div>
        </div>
      )}

      {/* ── Reviews list ─────────────────────────────────────────────────────── */}
      {ratings.length === 0 ? (
        <div className="text-center py-8">
          <div className="text-4xl mb-3">⭐</div>
          <p className="text-gray-500 text-sm">No reviews yet. Be the first to review this product!</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {ratings.map((r) => {
              const isExpanded = expandedId === r._id;
              const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" }) : "";
              return (
                <div key={r._id}
                  className="bg-white border border-gray-100 rounded-2xl p-4 cursor-pointer hover:border-gray-300 hover:shadow-sm transition-all"
                  onClick={() => setExpandedId(isExpanded ? null : r._id)}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-sm font-bold text-orange-700 shrink-0">
                        {(r.reviewerName || "U")[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StarDisplay value={r.stars} size="sm" />
                          <span className="text-xs font-semibold text-gray-700 truncate">{r.reviewerName || "User"}</span>
                        </div>
                        {!isExpanded && r.review && (
                          <p className="text-xs text-gray-400 truncate mt-0.5">{r.review}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-gray-400">{date}</span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                        className={`text-gray-300 transition-transform ${isExpanded ? "rotate-180" : ""}`}>
                        <polyline points="6 9 12 15 18 9"/>
                      </svg>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-gray-100">
                      <p className="text-sm text-gray-700 leading-relaxed">
                        {r.review || <span className="italic text-gray-400">No written review.</span>}
                      </p>
                      <div className="mt-3 flex items-center gap-3 text-xs text-gray-400 flex-wrap">
                        <span>⭐ {r.stars}/5 stars</span>
                        <span>·</span>
                        <span>Contributes {((r.stars / 5) * 3).toFixed(1)} pts to score</span>
                        <span>·</span>
                        <span>{date}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}

// ── Score Tab ────────────────────────────────────────────────────────────────
function ProductScoreTab({ product }) {
  const [breakdown, setBreakdown] = useState(null);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    if (!product?._id) return;
    scoresAPI.breakdown(product._id)
      .then(r => setBreakdown(r.data?.data || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [product?._id]);

  const total = product?.totalScore || 0;
  const paramScore  = breakdown?.parameterAIScore || product?.parameterAIScore || 0;
  const buyerScore  = breakdown?.buyerRatingScore  || product?.buyerRatingScore  || 0;
  const returnScore = breakdown?.returnRateScore   || product?.returnRateScore   || 0;
  const descScore   = breakdown?.descriptionScore  || product?.descriptionScore  || 0;
  const avgStars    = breakdown?.avgBuyerStars     || 0;
  const reviewCount = breakdown?.totalBuyerRatings || 0;

  return (
    <div className="space-y-5">
      <ProductScoreBadge
        totalScore={total}
        parameterAIScore={paramScore}
        buyerRatingScore={buyerScore}
        returnRateScore={returnScore}
        descriptionScore={descScore}
        reviewCount={reviewCount}
        avgBuyerStars={avgStars}
        size="lg"
        showBreakdown={true}
      />

      {/* Parameter AI breakdown */}
      {breakdown?.parameterBreakdown?.length > 0 && (
        <div className="rounded-2xl p-5 bg-purple-50 border border-purple-100">
          <p className="text-xs font-bold text-purple-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            🤖 AI Parameter Breakdown
          </p>
          <div className="grid grid-cols-2 gap-2">
            {breakdown.parameterBreakdown.map((pb, i) => (
              <div key={i} className="bg-white rounded-xl p-3 border border-purple-100">
                <p className="text-xs font-bold text-gray-800 truncate">{pb.attributeLabel}</p>
                <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                  <span>Value: <strong>{pb.vendorValue ?? "—"}</strong></span>
                  <span>/ Limit: <strong>{pb.limitValue}</strong></span>
                </div>
                <div className="flex items-center justify-between mt-1 text-[11px]">
                  <span className={`font-semibold ${pb.influence === "positive" ? "text-green-600" : "text-red-600"}`}>
                    {pb.influence === "positive" ? "Higher = better" : "Lower = better"}
                  </span>
                  <span className="font-bold text-purple-700">+{pb.scoreContribution.toFixed(2)} pts</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* How scores work */}
      <div className="rounded-2xl p-5 bg-gray-50 border border-gray-100">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">How the 10-point score works</p>
        <div className="space-y-3 text-sm text-gray-600">
          {[
            ["🤖", "AI Parameters (0–5 pts)", "Calculated when vendor fills product attribute values against admin-defined benchmarks"],
            ["📝", "Description Quality (0–1 pt)", "Based on title clarity, description length, relevant keywords, and category-specific terms"],
            ["⭐", "Buyer Rating (0–3 pts)", "Average buyer stars (1–5) converted to 0–3 pts. Updated every time a review is submitted"],
            ["↩️", "Return Rate (0–2 pts)", "Lower product return rate = higher score. Updated after each order cycle"],
          ].map(([icon, title, desc]) => (
            <div key={title} className="flex items-start gap-3">
              <span className="text-lg shrink-0">{icon}</span>
              <div>
                <p className="font-semibold text-gray-800 text-xs">{title}</p>
                <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Main ProductDetail ───────────────────────────────────────────────────────
export default function ProductDetail() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const addToCart  = useCartStore((s) => s.addToCart);
  const showToast  = useToastStore((s) => s.showToast);
  const { wishlist, toggleWishlist } = useWishlistStore();

  const [product, setProduct]     = useState(null);
  const [images, setImages]       = useState([]);
  const [attributes, setAttributes] = useState([]);
  const [vendor, setVendor]       = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity]   = useState(1);
  const [loading, setLoading]     = useState(true);
  const [adding, setAdding]       = useState(false);
  const [similar, setSimilar]     = useState([]);
  const [tab, setTab]             = useState("desc");

  const isWishlisted = wishlist?.some((w) => w._id === id);

  useEffect(() => {
    setLoading(true); setSimilar([]); setActiveImage(0); setQuantity(1);
    marketplaceAPI.getProductDetails(id)
      .then((res) => {
        const data = res.data?.data;
        setProduct(data?.product || null);
        setVendor(data?.vendor || null);
        setAttributes(data?.attributes || []);
        const imgs = [];
        if (data?.primaryImage?.imageUrl) imgs.push(data.primaryImage);
        (data?.images || []).forEach((img) => {
          if (!imgs.find((i) => i.imageUrl === img.imageUrl)) imgs.push(img);
        });
        setImages(imgs);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    marketplaceAPI.getSimilarProducts(id)
      .then((res) => setSimilar(res.data?.data || []))
      .catch(() => {});
  }, [id]);

  const handleAddToCart = async () => {
    setAdding(true);
    const imageUrl      = images[activeImage]?.imageUrl || null;
    const effectivePrice = product.effectivePrice ?? product.price;
    const result = await addToCart(product._id, quantity, {
      title: product.title, price: effectivePrice, imageUrl, vendor: vendor?.shopName || "",
    });
    setAdding(false);
    if (result?.success !== false) showToast({ message: "Added to cart!", type: "success" });
    else showToast({ message: result?.message || "Failed to add to cart", type: "error" });
  };

  if (loading) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-orange-200 border-t-orange-500 rounded-full animate-spin" />
    </div>
  );

  if (!product) return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
      <p className="text-gray-500">Product not found</p>
      <button onClick={() => navigate(-1)} className="text-sm font-semibold text-orange-600 hover:underline">Go back</button>
    </div>
  );

  const effectivePrice    = product.effectivePrice ?? product.price;
  const totalDiscountPct  = product.totalDiscountPercent || 0;
  const hasDiscount       = totalDiscountPct > 0 && effectivePrice < product.price;
  const inStock           = product.stock > 0;
  const totalScore        = product.totalScore || 0;
  const reviewCount       = product.reviewCount || 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Back */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 mb-6 transition-colors group">
          <span className="group-hover:-translate-x-0.5 transition-transform">←</span> Back
        </button>

        {/* ── Main product grid ─────────────────────────────────────────────── */}
        <div className="grid lg:grid-cols-2 gap-10">
          {/* Images */}
          <div className="space-y-4">
            <div className="aspect-square rounded-3xl overflow-hidden bg-white border border-gray-100 shadow-sm">
              {images.length > 0 ? (
                <img src={images[activeImage]?.imageUrl} alt={product.title} className="w-full h-full object-contain" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-200 text-6xl">📦</div>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((img, i) => (
                  <button key={i} onClick={() => setActiveImage(i)}
                    className={`flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all ${i === activeImage ? "border-gray-900 shadow-md" : "border-gray-200 hover:border-gray-400"}`}>
                    <img src={img.imageUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-orange-500 uppercase tracking-widest mb-2">
                {product.productCategory || "Product"}
              </p>
              <h1 className="text-2xl font-bold text-gray-900 leading-tight">{product.title}</h1>

              {/* Score badge — now shows /10 */}
              <div className="mt-3 flex items-center gap-3 flex-wrap">
                <ProductScoreBadge
                  totalScore={totalScore}
                  parameterAIScore={product.parameterAIScore || 0}
                  buyerRatingScore={product.buyerRatingScore || 0}
                  returnRateScore={product.returnRateScore || 0}
                  descriptionScore={product.descriptionScore || 0}
                  reviewCount={reviewCount}
                  size="md"
                />
                {reviewCount > 0 && (
                  <button onClick={() => setTab("reviews")} className="text-xs text-orange-600 hover:underline font-semibold">
                    See all reviews →
                  </button>
                )}
              </div>
            </div>

            {/* Price */}
            <div className="flex items-end gap-3 flex-wrap">
              <span className="text-3xl font-bold text-gray-900">₹{effectivePrice?.toLocaleString()}</span>
              {hasDiscount && (
                <>
                  <span className="text-lg text-gray-400 line-through">₹{product.price?.toLocaleString()}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-green-100 text-green-700 text-sm font-bold">{totalDiscountPct}% off</span>
                </>
              )}
            </div>

            {/* Delivery */}
            <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 rounded-xl px-4 py-3">
              <span>🚚</span>
              <span>Delivery in <strong className="text-gray-700">{product.minDeliveryDays}–{product.maxDeliveryDays} days</strong></span>
            </div>

            {/* Stock */}
            {inStock ? (
              <div className="flex items-center gap-2 text-sm text-green-600 font-medium">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                In Stock ({product.stock} available)
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-red-500 font-medium">
                <div className="w-2 h-2 rounded-full bg-red-500" />
                Currently out of stock
              </div>
            )}

            {/* Quantity */}
            {inStock && (
              <div className="flex items-center gap-4">
                <span className="text-sm font-semibold text-gray-700">Qty</span>
                <div className="flex items-center border-2 border-gray-200 rounded-xl overflow-hidden bg-white">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 text-xl font-light transition-colors">−</button>
                  <span className="w-10 h-10 flex items-center justify-center text-sm font-bold text-gray-900">{quantity}</span>
                  <button onClick={() => setQuantity(Math.min(product.stock, quantity + 1))} className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 text-xl font-light transition-colors">+</button>
                </div>
                {quantity > 1 && <span className="text-sm text-gray-400">= ₹{(effectivePrice * quantity).toLocaleString()}</span>}
              </div>
            )}

            {/* CTAs */}
            <div className="flex gap-3">
              <button onClick={handleAddToCart} disabled={adding || !inStock}
                className="flex-1 py-4 rounded-xl text-sm font-bold transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
                style={{ background: inStock ? "linear-gradient(135deg,#1a1a1a,#3a3a3a)" : "#d1d5db", color: "white", boxShadow: inStock ? "0 4px 16px rgba(0,0,0,0.2)" : "none" }}>
                {adding ? <span className="flex items-center justify-center gap-2"><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />Adding…</span>
                  : !inStock ? "Out of Stock" : "Add to Cart"}
              </button>
              <button onClick={async () => { if (!inStock) return; await handleAddToCart(); navigate("/checkout"); }}
                disabled={!inStock}
                className="flex-1 py-4 rounded-xl text-sm font-bold border-2 border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]">
                Buy Now
              </button>
            </div>

            {/* Vendor */}
            {vendor && (
              <Link to={`/vendor/${vendor._id}`}
                className="flex items-center gap-3 p-4 bg-white border border-gray-100 rounded-2xl hover:border-gray-300 hover:shadow-sm transition-all group">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
                  style={{ background: "linear-gradient(135deg, #f97316, #ea580c)" }}>
                  {vendor.shopName?.[0]?.toUpperCase() || "V"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-gray-400 font-medium">Sold by</p>
                  <p className="text-sm font-bold text-gray-900 truncate group-hover:text-orange-600 transition-colors">{vendor.shopName || "Vendor"}</p>
                  {vendor.businessType && <p className="text-xs text-gray-400">{vendor.businessType}</p>}
                </div>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-300 flex-shrink-0 group-hover:translate-x-0.5 transition-transform"><polyline points="9 18 15 12 9 6"/></svg>
              </Link>
            )}

            {/* Trust */}
            <div className="grid grid-cols-3 gap-2.5">
              {[{ icon: "🔒", label: "Secure\nPayment" }, { icon: "↩️", label: "Easy\nReturns" }, { icon: "🚚", label: "Fast\nDelivery" }].map((b) => (
                <div key={b.label} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
                  <span className="text-xl">{b.icon}</span>
                  <p className="text-[10px] text-gray-500 mt-1 font-medium leading-snug whitespace-pre-line">{b.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Tabs ─────────────────────────────────────────────────────────── */}
        <div className="mt-12 bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-100 overflow-x-auto">
            {[
              { key: "desc",    label: "Description" },
              { key: "specs",   label: "Specifications" },
              { key: "score",   label: `⭐ Score${totalScore > 0 ? ` ${totalScore.toFixed(1)}/10` : ""}` },
              { key: "reviews", label: `Reviews${reviewCount > 0 ? ` (${reviewCount})` : ""}` },
            ].map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`px-6 py-4 text-sm font-semibold whitespace-nowrap transition-all border-b-2 flex-shrink-0 ${
                  tab === t.key ? "border-gray-900 text-gray-900" : "border-transparent text-gray-400 hover:text-gray-700 hover:border-gray-200"
                }`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="p-7">
            {tab === "desc" && (
              product.description
                ? <p className="text-gray-600 leading-relaxed text-sm whitespace-pre-line">{product.description}</p>
                : <p className="text-gray-400 text-sm">No description available.</p>
            )}
            {tab === "specs" && (
              attributes.length === 0
                ? <p className="text-gray-400 text-sm">No specifications available.</p>
                : <div className="divide-y divide-gray-50">
                    {attributes.map((a, i) => (
                      <div key={i} className="flex items-start gap-6 py-3">
                        <span className="w-36 flex-shrink-0 text-xs font-semibold text-gray-400 uppercase tracking-wide pt-0.5">
                          {a.label || a.attribute?.label || a.attributeCode}
                        </span>
                        <span className="text-sm text-gray-900 font-medium">
                          {String(a.value)}{a.unit ? ` ${a.unit}` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
            )}
            {tab === "score" && <ProductScoreTab product={product} />}
            {tab === "reviews" && <ProductReviewsTab productId={id} />}
          </div>
        </div>

        {/* ── Similar ──────────────────────────────────────────────────────── */}
        {similar.length > 0 && (
          <div className="mt-12">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900">You might also like</h2>
              <Link to="/market" className="text-sm font-semibold text-orange-600 hover:text-orange-700 transition">View all →</Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {similar.slice(0, 5).map((p) => <ProductCard key={p._id} product={p} />)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
