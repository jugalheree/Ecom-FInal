import { useEffect, useState, useMemo, useCallback } from "react";
import { useAuthStore } from "../../store/authStore";
import { ratingAPI, vendorAPI, scoresAPI } from "../../services/apis/index";

function Stars({ value, size = 14 }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map((s) => (
        <svg key={s} width={size} height={size} viewBox="0 0 24 24"
          fill={s <= Math.round(value) ? "#ff7d07" : "#e2e2e8"} stroke="none">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      ))}
    </div>
  );
}

function RatingBar({ label, count, total }) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-ink-500 w-3 font-semibold">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-ink-100 overflow-hidden">
        <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-ink-400 w-6 text-right font-medium">{count}</span>
    </div>
  );
}

function ScoreGauge({ score }) {
  const color = score >= 80 ? "text-green-600" : score >= 60 ? "text-amber-600" : "text-red-500";
  const bg = score >= 80 ? "bg-green-50 border-green-200" : score >= 60 ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200";
  const label = score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Fair" : "Needs Work";
  return (
    <div className={`rounded-2xl border-2 p-4 text-center ${bg}`}>
      <p className={`text-4xl font-display font-bold ${color}`}>{score}<span className="text-xl text-ink-400">/100</span></p>
      <p className={`text-sm font-semibold mt-1 ${color}`}>{label}</p>
      <p className="text-xs text-ink-400 mt-0.5">Vendor Score</p>
    </div>
  );
}

export default function VendorRatings() {
  const user = useAuthStore((s) => s.user);
  const [ratings, setRatings] = useState([]);
  const [stats, setStats] = useState({ avgRating: 0, totalRatings: 0 });
  const [vendorScore, setVendorScore] = useState(null);
  const [scoreTips, setScoreTips] = useState([]);
  const [vendorId, setVendorId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!user) return;
    vendorAPI.getProfile()
      .then((r) => {
        const data = r.data?.data;
        const vid = data?._id;
        setVendorId(vid);
        setVendorScore(data?.vendorScore ?? 100);
        if (vid) return ratingAPI.getVendorRatings(vid, { limit: 50 });
      })
      .then((r) => {
        if (r) {
          setRatings(r.data?.data?.ratings || []);
          setStats(r.data?.data?.stats || {});
        }
      })
      .finally(() => setLoading(false));
  }, [user]);

  const handleRefreshScore = useCallback(async () => {
    if (!vendorId) return;
    setRefreshing(true);
    try {
      const res = await scoresAPI.recomputeVendor(vendorId);
      const newScore = res.data?.data?.score;
      const tips     = res.data?.data?.tips || res.data?.data?.improvements || [];
      if (newScore !== undefined) setVendorScore(Math.max(0, newScore));
      setScoreTips(Array.isArray(tips) ? tips : []);
    } finally {
      setRefreshing(false);
    }
  }, [vendorId]);

  const { totalRatings, avgRating, breakdown } = useMemo(() => {
    const total = stats.totalRatings || ratings.length || 0;
    const avg = ratings.length > 0
      ? ratings.reduce((s, r) => s + (Number(r.stars) || 0), 0) / ratings.length
      : stats.avgRating || 0;
    const bd = [5,4,3,2,1].map((star) => ratings.filter((r) => r.stars === star).length);
    return { totalRatings: total, avgRating: Math.max(0, avg), breakdown: bd };
  }, [ratings, stats]);

  if (loading) {
    return (
      <div className="min-h-screen bg-sand-50 p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {[1,2,3].map((i) => <div key={i} className="card p-6"><div className="skeleton h-20 rounded-xl"/></div>)}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand-50 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">

        {/* Header */}
        <div className="mb-8">
          <p className="section-label">Vendor Dashboard</p>
          <h1 className="text-3xl font-display font-bold text-ink-900 mt-1">Ratings & Reviews</h1>
          <p className="text-ink-500 text-sm mt-1">See what buyers are saying about your shop</p>
        </div>

        {/* Score + Stats row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {/* Vendor AI Score */}
          <div className="sm:col-span-1">
            <div className="card p-5 h-full flex flex-col justify-between">
              <div className="flex items-start justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-500">Vendor Score</p>
                <button onClick={handleRefreshScore} disabled={refreshing}
                  className="text-xs text-brand-600 hover:text-brand-700 font-semibold disabled:opacity-50 flex items-center gap-1">
                  {refreshing ? (
                    <span className="inline-block w-3 h-3 border border-brand-400 border-t-brand-600 rounded-full animate-spin" />
                  ) : "↻"} Refresh
                </button>
              </div>
              <ScoreGauge score={Math.max(0, vendorScore ?? 100)} />
              {/* Dynamic improvement tips — populated after Refresh */}
              {scoreTips.length > 0 && (
                <div className="mt-3 rounded-xl bg-orange-50 border border-orange-100 px-3 py-2.5">
                  <p className="text-[10px] font-bold text-orange-700 uppercase tracking-wider mb-1.5">💡 Improve Your Score</p>
                  <ul className="space-y-1">
                    {scoreTips.map((tip, i) => (
                      <li key={i} className="text-[11px] text-orange-700 flex items-start gap-1">
                        <span className="font-bold shrink-0">→</span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {scoreTips.length === 0 && !refreshing && vendorScore !== null && (
                <p className="text-[11px] text-ink-400 mt-3 text-center italic">Hit Refresh to get personalised tips</p>
              )}
            </div>
          </div>

          {/* Average rating */}
          <div className="sm:col-span-2">
            <div className="card p-5 h-full">
              <p className="text-xs font-bold uppercase tracking-widest text-ink-500 mb-4">Buyer Ratings</p>
              <div className="flex items-start gap-6">
                <div className="text-center flex-shrink-0">
                  <p className="text-5xl font-display font-bold text-ink-900">{avgRating.toFixed(1)}</p>
                  <Stars value={avgRating} size={16} />
                  <p className="text-xs text-ink-400 mt-1">{totalRatings} review{totalRatings !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex-1 space-y-2 pt-1">
                  {[5,4,3,2,1].map((star, i) => (
                    <RatingBar key={star} label={star} count={breakdown[i]} total={totalRatings} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Reviews list */}
        <div>
          <h2 className="text-lg font-display font-bold text-ink-900 mb-4">
            All Reviews
            <span className="ml-2 text-sm font-normal text-ink-400">({totalRatings})</span>
          </h2>

          {ratings.length === 0 ? (
            <div className="card p-12 text-center">
              <div className="text-4xl mb-3">⭐</div>
              <p className="font-display font-bold text-ink-900">No reviews yet</p>
              <p className="text-ink-500 text-sm mt-1 max-w-xs mx-auto">
                When buyers rate your shop after delivery, their reviews will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {ratings.map((r) => (
                <div key={r._id} className="card p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-brand-50 border border-brand-100 flex items-center justify-center font-bold text-brand-600 flex-shrink-0 uppercase">
                      {r.reviewerName?.[0] || "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <p className="font-semibold text-sm text-ink-900">{r.reviewerName || "Anonymous"}</p>
                        <Stars value={r.stars} size={13} />
                        <span className="text-xs text-ink-400 ml-auto">
                          {r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" }) : ""}
                        </span>
                      </div>
                      {r.review && <p className="text-sm text-ink-600 leading-relaxed">{r.review}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};