// /**
//  * ProductScoreBadge — shows total 5★ score (aiScore + ratingScore)
//  * Used in: ProductCard, ProductDetail, VendorProducts, AdminProducts
//  *
//  * Props:
//  *   aiScore     {number}  0–2.5  (AI quality half)
//  *   ratingScore {number}  0–2.5  (community reviews half)
//  *   size        "sm"|"md"|"lg"
//  *   showBreakdown {bool}  show split bars
//  */
// export default function ProductScoreBadge({
//   aiScore = 0,
//   ratingScore = 0,
//   autoCategoryRating = 0, // 1-5 score from AI parameters
//   reviewCount = 0,
//   size = "sm",
//   showBreakdown = false,
// }) {
//   // If autoCategoryRating exists, it's the primary quality score (1-5).
//   // Otherwise, use the legacy aiScore (0-2.5) + ratingScore (0-2.5)
//   const total = autoCategoryRating > 0 
//     ? autoCategoryRating 
//     : Math.min(5, aiScore + ratingScore);
    
//   const totalPct = (total / 5) * 100;

//   const color =
//     total >= 4.5 ? "#059669" : // Emerald 600
//     total >= 4   ? "#10b981" : // Emerald 500
//     total >= 3   ? "#f59e0b" : // Amber 500
//     total >= 2   ? "#ef4444" : // Red 500
//     "#8e8e9a";

//   const starSize = size === "lg" ? 18 : size === "md" ? 14 : 11;
//   const textSize = size === "lg" ? "text-sm" : size === "md" ? "text-xs" : "text-[11px]";

//   if (!showBreakdown) {
//     // Compact inline badge
//     return (
//       <div className="flex items-center gap-1">
//         {/* Stars */}
//         <div className="flex">
//           {[1, 2, 3, 4, 5].map((s) => {
//             const filled = s <= Math.floor(total);
//             const half   = !filled && s === Math.ceil(total) && total % 1 >= 0.3;
//             return (
//               <svg key={s} width={starSize} height={starSize} viewBox="0 0 24 24">
//                 <defs>
//                   <linearGradient id={`half-${s}`} x1="0" x2="1" y1="0" y2="0">
//                     <stop offset="50%" stopColor="#ff7d07"/>
//                     <stop offset="50%" stopColor="#d9d9de"/>
//                   </linearGradient>
//                 </defs>
//                 <polygon
//                   points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
//                   fill={filled ? "#ff7d07" : half ? `url(#half-${s})` : "#d9d9de"}
//                   stroke="none"
//                 />
//               </svg>
//             );
//           })}
//         </div>
//         <span className={`${textSize} font-bold`} style={{ color }}>
//           {total.toFixed(1)}
//         </span>
//         {reviewCount > 0 && (
//           <span className={`${textSize} text-ink-400`}>({reviewCount})</span>
//         )}
//         {/* Mini AI badge */}
//         {aiScore > 0 && (
//           <span
//             className="text-[9px] font-bold px-1 py-0.5 rounded"
//             style={{ background: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0" }}
//             title={`AI Quality Score: ${aiScore.toFixed(1)}/2.5`}
//           >
//             🤖 {aiScore.toFixed(1)}
//           </span>
//         )}
//       </div>
//     );
//   }

//   // Full breakdown card
//   return (
//     <div className="rounded-2xl border-2 border-ink-200 overflow-hidden">
//       {/* Header */}
//       <div className="px-5 py-4 flex items-center gap-4" style={{ background: "linear-gradient(135deg,#131318,#2a2a35)" }}>
//         <div className="text-center">
//           <p className="text-4xl font-bold text-white font-display">{total.toFixed(1)}</p>
//           <div className="flex justify-center mt-1">
//             {[1,2,3,4,5].map(s => (
//               <svg key={s} width="14" height="14" viewBox="0 0 24 24">
//                 <polygon
//                   points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
//                   fill={s <= Math.round(total) ? "#ff7d07" : "#444"}
//                   stroke="none"
//                 />
//               </svg>
//             ))}
//           </div>
//           <p className="text-[11px] text-ink-400 mt-1">out of 5</p>
//         </div>
//         <div className="flex-1 space-y-3">
//           {/* AutoCategory Rating (If present) */}
//           {autoCategoryRating > 0 && (
//             <div>
//               <div className="flex justify-between text-xs mb-1">
//                 <span className="text-ink-300 font-medium">✨ AI Quality Score</span>
//                 <span className="font-bold text-brand-400">
//                   {autoCategoryRating.toFixed(1)}/5.0
//                 </span>
//               </div>
//               <div className="h-2 rounded-full bg-white/10 overflow-hidden">
//                 <div
//                   className="h-full rounded-full transition-all duration-1000"
//                   style={{
//                     width: `${(autoCategoryRating / 5) * 100}%`,
//                     background: "linear-gradient(90deg, #f59e0b, #10b981)",
//                   }}
//                 />
//               </div>
//             </div>
//           )}

//           {/* Legacy AI Score bar (Only show if no autoCategoryRating) */}
//           {(!autoCategoryRating || autoCategoryRating === 0) && (
//             <div>
//               <div className="flex justify-between text-xs mb-1">
//                 <span className="text-ink-300 font-medium">🤖 Basic Quality</span>
//                 <span className="font-bold" style={{ color: aiScore >= 1.5 ? "#10b981" : aiScore >= 1 ? "#f59e0b" : "#ef4444" }}>
//                   {aiScore.toFixed(1)}/2.5
//                 </span>
//               </div>
//               <div className="h-2 rounded-full bg-white/10 overflow-hidden">
//                 <div
//                   className="h-full rounded-full transition-all duration-700"
//                   style={{
//                     width: `${(aiScore / 2.5) * 100}%`,
//                     background: "linear-gradient(90deg, #6366f1, #8b5cf6)",
//                   }}
//                 />
//               </div>
//             </div>
//           )}
//           {/* Community bar */}
//           <div>
//             <div className="flex justify-between text-xs mb-1">
//               <span className="text-ink-300 font-medium">⭐ Community</span>
//               <span className="font-bold" style={{ color: ratingScore >= 1.5 ? "#10b981" : ratingScore >= 1 ? "#f59e0b" : "#ef4444" }}>
//                 {ratingScore.toFixed(1)}/2.5
//               </span>
//             </div>
//             <div className="h-2 rounded-full bg-white/10 overflow-hidden">
//               <div
//                 className="h-full rounded-full transition-all duration-700"
//                 style={{
//                   width: `${(ratingScore / 2.5) * 100}%`,
//                   background: "linear-gradient(90deg, #f59e0b, #ff7d07)",
//                 }}
//               />
//             </div>
//           </div>
//         </div>
//       </div>
//       {/* Footer */}
//       <div className="px-5 py-3 bg-ink-50 flex items-center justify-between">
//         <p className="text-xs text-ink-500">
//           {autoCategoryRating > 0 
//            ? "Verified by TradeSphere AI Evaluation Matrix"
//            : `Based on ${reviewCount} review${reviewCount !== 1 ? "s" : ""} + AI content analysis`}
//         </p>
//         <div className="flex items-center gap-1.5">
//           {autoCategoryRating > 0 ? (
//             <>
//               <span className="w-2 h-2 rounded-full bg-brand-500" />
//               <span className="text-[11px] text-ink-400">AI Verified</span>
//             </>
//           ) : (
//             <>
//               <span className="w-2 h-2 rounded-full bg-purple-500" />
//               <span className="text-[11px] text-ink-400">AI</span>
//               <span className="w-2 h-2 rounded-full bg-amber-500 ml-2" />
//               <span className="text-[11px] text-ink-400">Community</span>
//             </>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }






















/**
 * ProductScoreBadge — shows total 10-point product score
 *
 * New scoring system (out of 10):
 *   parameterAIScore  0–5   (AI model from attribute values)
 *   buyerRatingScore  0–3   (buyer stars converted)
 *   returnRateScore   0–2   (lower returns = higher score)
 *   descriptionScore  0–1   (description quality)
 */
export default function ProductScoreBadge({
  totalScore       = 0,
  parameterAIScore = 0,
  buyerRatingScore = 0,
  returnRateScore  = 0,
  descriptionScore = 0,
  reviewCount      = 0,
  avgBuyerStars    = 0,
  size             = "sm",
  showBreakdown    = false,

  // Legacy props for backward compat
  aiScore     = 0,
  ratingScore = 0,
  autoCategoryRating = 0,
}) {
  // Determine the actual total to display
  const displayTotal = totalScore > 0
    ? totalScore
    : autoCategoryRating > 0
      ? autoCategoryRating * 2   // old system was /5, new is /10
      : Math.min(10, (aiScore + ratingScore) * 2); // legacy /5 → /10

  const totalPct = (displayTotal / 10) * 100;

  const color =
    displayTotal >= 8   ? "#059669" :
    displayTotal >= 6   ? "#10b981" :
    displayTotal >= 4   ? "#f59e0b" :
    displayTotal >= 2   ? "#ef4444" : "#8e8e9a";

  const starSize  = size === "lg" ? 18 : size === "md" ? 14 : 11;
  const textSize  = size === "lg" ? "text-sm" : size === "md" ? "text-xs" : "text-[11px]";

  // For star display: convert /10 score to /5 range
  const starsOut5 = displayTotal / 2;

  if (!showBreakdown) {
    return (
      <div className="flex items-center gap-1.5">
        {/* Stars (out of 5, based on /10 score) */}
        <div className="flex">
          {[1,2,3,4,5].map((s) => {
            const filled = s <= Math.floor(starsOut5);
            const half   = !filled && s === Math.ceil(starsOut5) && starsOut5 % 1 >= 0.3;
            return (
              <svg key={s} width={starSize} height={starSize} viewBox="0 0 24 24">
                <defs>
                  <linearGradient id={`half-${s}-${displayTotal}`} x1="0" x2="1" y1="0" y2="0">
                    <stop offset="50%" stopColor="#ff7d07"/>
                    <stop offset="50%" stopColor="#d9d9de"/>
                  </linearGradient>
                </defs>
                <polygon
                  points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
                  fill={filled ? "#ff7d07" : half ? `url(#half-${s}-${displayTotal})` : "#d9d9de"}
                  stroke="none"
                />
              </svg>
            );
          })}
        </div>
        <span className={`${textSize} font-bold`} style={{ color }}>
          {displayTotal.toFixed(1)}
        </span>
        <span className={`${textSize} text-ink-400 font-normal`}>/10</span>
        {reviewCount > 0 && (
          <span className={`${textSize} text-ink-400`}>({reviewCount})</span>
        )}
      </div>
    );
  }

  // ── Full breakdown card ───────────────────────────────────────────────────
  return (
    <div className="rounded-2xl border-2 border-ink-200 overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex items-center gap-4" style={{ background: "linear-gradient(135deg,#131318,#2a2a35)" }}>
        <div className="text-center shrink-0">
          <p className="text-4xl font-bold text-white font-display">{displayTotal.toFixed(1)}</p>
          <p className="text-[11px] text-ink-400 mt-1">out of 10</p>
          {reviewCount > 0 && (
            <p className="text-[10px] text-ink-500 mt-0.5">{reviewCount} review{reviewCount !== 1 ? "s" : ""}</p>
          )}
        </div>

        <div className="flex-1 space-y-2.5">
          {/* Parameter AI Score bar */}
          <ScoreBar
            label="🤖 AI Parameters"
            value={parameterAIScore}
            max={5}
            color="#a855f7"
            tooltip="Score from vendor's attribute values vs admin AI parameters"
          />
          {/* Buyer Rating bar */}
          <ScoreBar
            label="⭐ Buyer Rating"
            value={buyerRatingScore}
            max={3}
            color="#f59e0b"
            tooltip={avgBuyerStars > 0 ? `Avg: ${avgBuyerStars.toFixed(1)}/5 stars` : "No buyer ratings yet"}
          />
          {/* Return Rate bar */}
          <ScoreBar
            label="↩️ Return Rate"
            value={returnRateScore}
            max={2}
            color="#3b82f6"
            tooltip="Lower return rate = higher score"
          />
          {/* Description bar */}
          <ScoreBar
            label="📝 Description"
            value={descriptionScore}
            max={1}
            color="#10b981"
            tooltip="Description quality and keyword richness"
          />
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3 bg-ink-50 flex items-center justify-between">
        <p className="text-xs text-ink-500">
          Total score out of 10 · {reviewCount} review{reviewCount !== 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-3 text-[10px] text-ink-400 flex-wrap justify-end">
          <LegendDot color="#a855f7" label="AI /5" />
          <LegendDot color="#f59e0b" label="Buyer /3" />
          <LegendDot color="#3b82f6" label="Returns /2" />
          <LegendDot color="#10b981" label="Desc /1" />
        </div>
      </div>
    </div>
  );
}

function ScoreBar({ label, value, max, color, tooltip }) {
  const pct = Math.round((value / max) * 100);
  return (
    <div title={tooltip}>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-ink-300 font-medium">{label}</span>
        <span className="font-bold" style={{ color }}>
          {value.toFixed(1)}<span className="text-ink-500 font-normal">/{max}</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

function LegendDot({ color, label }) {
  return (
    <span className="flex items-center gap-1">
      <span className="w-2 h-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}