import { useState, useEffect, useRef, memo } from "react";
import { scoresAPI } from "../../services/apis/index";

/**
 * AIScorePreview
 *
 * Shows a live preview of the product's expected score breakdown as the
 * vendor types. Shows both:
 *   - Description score (0–1) from title/description quality
 *   - Parameter AI score (0–5) from vendor-filled attribute values vs admin AI params
 *
 * Total shown out of 10 (buyer + return rate will be added post-sale).
 *
 * NOTE: aiParams is passed as a prop from the parent (AddProduct) to avoid
 * a double fetch — parent already calls getAIParameters for its own use.
 */
export const AIScorePreview = memo(function AIScorePreview({ title, description, productCategory, categoryId, parameterValues = {}, aiParams = [] }) {
  const [score, setScore]     = useState(null);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (!title && !description && Object.keys(parameterValues).length === 0) {
      setScore(null); return;
    }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await scoresAPI.preview({
          title:           title || "",
          description:     description || "",
          productCategory: productCategory || "GENERAL",
          categoryId:      categoryId || undefined,
          parameterValues: parameterValues || {},
        });
        const raw = res.data?.data || null;
        if (raw) {
          setScore({
            ...raw,
            descriptionScore:  Math.max(0, raw.descriptionScore  || 0),
            parameterAIScore:  Math.max(0, raw.parameterAIScore  || 0),
            totalScorePreview: Math.max(0, raw.totalScorePreview || 0),
          });
        } else {
          setScore(null);
        }
      } catch {
        // Local fallback for description score
        const descLen   = (description || "").trim().length;
        const descScore = descLen===0?0: descLen<30?0.045: descLen<80?0.114: descLen<150?0.182: descLen<300?0.25: descLen<500?0.309: 0.364;
        const words     = (title || "").trim().split(/\s+/).filter(Boolean).length;
        const titleScore = words<2?0.045: words<4?0.114: words<7?0.182: 0.227;
        const ds = Math.min(1, descScore + titleScore);
        setScore({ descriptionScore: ds, parameterAIScore: 0, totalScorePreview: ds, tips: [], breakdown: null, parameterBreakdown: [] });
      } finally { setLoading(false); }
    }, 600);
  }, [title, description, productCategory, categoryId, JSON.stringify(parameterValues)]);

  if (!score && !loading) return null;

  const descScore  = Math.max(0, score?.descriptionScore  || 0);
  const paramScore = Math.max(0, score?.parameterAIScore  || 0);
  const totalPrev  = Math.max(0, score?.totalScorePreview || 0);
  // Buyer (3) + Return (2) will be added post-sale — show as pending
  const maxPostSale = 5;

  const descColor  = descScore  >= 0.7 ? "#10b981" : descScore  >= 0.4 ? "#f59e0b" : "#ef4444";
  const paramColor = paramScore >= 3.5 ? "#10b981" : paramScore >= 2   ? "#f59e0b" : paramScore > 0 ? "#ef4444" : "#8e8e9a";

  return (
    <div className="rounded-2xl border-2 border-ink-200 overflow-hidden transition-all duration-300">
      {/* Header */}
      <div className="px-5 py-3.5 flex items-center gap-3 bg-ink-50 border-b border-ink-100">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-600 to-purple-600 flex items-center justify-center text-white text-base shrink-0">
          🤖
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-ink-900">Live Score Preview</p>
          <p className="text-[11px] text-ink-500 mt-0.5">Updates as you type · Buyer rating & returns added after sale</p>
        </div>
        {loading && (
          <svg className="animate-spin w-5 h-5 text-brand-500 shrink-0" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
        )}
      </div>

      {score && !loading && (
        <div className="px-5 py-4 space-y-4 bg-white">

          {/* Score bars */}
          <div className="space-y-3">
            {/* Parameter AI Score */}
            {aiParams.length > 0 && (
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-xs font-semibold text-ink-600">🤖 AI Parameters Score</span>
                  <span className="text-sm font-bold" style={{ color: paramColor }}>
                    {paramScore.toFixed(1)}<span className="text-xs text-ink-400 font-normal">/5</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-ink-100 overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${(paramScore/5)*100}%`, background: `linear-gradient(90deg, #a855f7, #7c3aed)` }} />
                </div>
                {/* Parameter breakdown */}
                {score.parameterBreakdown?.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {score.parameterBreakdown.map((pb, i) => {
                      const pct = pb.scoreContribution > 0 ? Math.round((pb.scoreContribution / (pb.intensity || 1)) * 100) : 0;
                      return (
                        <div key={i} className="rounded-lg px-2.5 py-2 bg-purple-50 border border-purple-100">
                          <p className="text-[10px] font-semibold text-purple-800 truncate">{pb.attributeLabel}</p>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-[10px] text-purple-600">
                              {pb.vendorValue ?? "—"} / {pb.limitValue}
                            </span>
                            <span className={`text-[9px] font-bold px-1 rounded ${pb.influence === "positive" ? "text-green-600" : "text-red-600"}`}>
                              {pb.influence === "positive" ? "+" : "-"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {/* Show params not yet filled */}
                    {aiParams.filter(p => !Object.keys(parameterValues).includes(p.code) || parameterValues[p.code] === "").map((p, i) => (
                      <div key={`empty-${i}`} className="rounded-lg px-2.5 py-2 bg-ink-50 border border-dashed border-ink-200">
                        <p className="text-[10px] font-semibold text-ink-500 truncate">{p.label}</p>
                        <p className="text-[10px] text-ink-400 mt-0.5">not filled yet</p>
                      </div>
                    ))}
                  </div>
                )}
                {aiParams.length > 0 && Object.keys(parameterValues).filter(k => parameterValues[k]).length === 0 && (
                  <p className="text-[11px] text-ink-400 mt-1.5 italic">Fill the AI parameter fields above to see your parameter score</p>
                )}
              </div>
            )}

            {/* Description Score */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-xs font-semibold text-ink-600">📝 Description Score</span>
                <span className="text-sm font-bold" style={{ color: descColor }}>
                  {descScore.toFixed(2)}<span className="text-xs text-ink-400 font-normal">/1</span>
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-ink-100 overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${descScore * 100}%`, background: `linear-gradient(90deg, ${descColor}, ${descColor}bb)` }} />
              </div>
              {/* Sub-breakdown */}
              {score.breakdown && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {[
                    ["📄 Description", score.breakdown.descriptionCompleteness, 0.8],
                    ["🏷️ Title",       score.breakdown.titleQuality,            0.5],
                    ["🔤 Keywords",    score.breakdown.keywordRichness,          0.5],
                    ["📦 Category",    score.breakdown.categoryTerms,            0.4],
                  ].map(([lbl, val, max]) => {
                    const p = Math.round((val / max) * 100);
                    const c = p >= 70 ? "#10b981" : p >= 40 ? "#f59e0b" : "#ef4444";
                    return (
                      <div key={lbl} className="rounded-lg px-2.5 py-2 bg-white border border-ink-100">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[10px] text-ink-500">{lbl}</span>
                          <span className="text-[10px] font-bold" style={{ color: c }}>{val?.toFixed(2)}/{max}</span>
                        </div>
                        <div className="h-1 rounded-full bg-ink-100 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${p}%`, background: c }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Score summary */}
          <div className="rounded-xl bg-gradient-to-r from-ink-50 to-brand-50/30 border border-ink-100 p-3">
            <p className="text-[11px] text-ink-500 font-semibold uppercase tracking-wider mb-2">Your score so far</p>
            <div className="flex items-end gap-1">
              <span className="text-2xl font-bold text-ink-900">{(paramScore + descScore).toFixed(1)}</span>
              <span className="text-sm text-ink-400 mb-0.5">/ 6 pts now</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-ink-500">
              <span>+ ⭐ Buyer rating <span className="font-semibold text-ink-700">0–3 pts</span> (post-sale)</span>
              <span>+ ↩️ Return rate <span className="font-semibold text-ink-700">0–2 pts</span> (post-sale)</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-ink-200 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-purple-500 transition-all duration-700"
                style={{ width: `${((paramScore + descScore) / 10) * 100}%` }} />
            </div>
            <p className="text-[10px] text-ink-400 mt-1 text-right">out of 10 total</p>
          </div>

          {/* Red flag notice */}
          {score.breakdown?.redFlagPenalty < 0 && (
            <div className="rounded-xl px-4 py-3 border border-red-200 bg-red-50 flex items-start gap-2">
              <span className="text-red-500 shrink-0">🚩</span>
              <div>
                <p className="text-xs font-bold text-red-700">Red Flag Detected (−0.2 penalty)</p>
                <p className="text-[11px] text-red-600 mt-0.5">Avoid exaggerated claims like "best in world" or "guaranteed results".</p>
              </div>
            </div>
          )}

          {/* Tips — dynamic from API score response */}
          {score.tips?.length > 0 && (
            <div className="rounded-xl px-4 py-3 bg-orange-50 border border-orange-100">
              <p className="text-[11px] font-bold text-orange-700 uppercase tracking-wider mb-2">💡 Improve your score</p>
              <ul className="space-y-1">
                {score.tips.map((tip, i) => (
                  <li key={i} className="text-xs text-orange-700 flex items-start gap-1.5">
                    <span className="font-bold shrink-0 mt-0.5">→</span>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
});