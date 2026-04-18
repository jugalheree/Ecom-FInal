/**
 * aiScoring.js — Product scoring for the 10-point rating system
 *
 * Total = 10 pts:
 *   5.0  parameterAIScore  (vendor attribute values vs admin AI params)
 *   3.0  buyerRatingScore  (buyer stars 1-5 → scaled to 0-3)
 *   2.0  returnRateScore   (lower returns = higher score)
 *   1.0  descriptionScore  (description quality, rescaled 0-2.5 → 0-1)
 */

const CATEGORY_KEYWORDS = {
  clothing:    ["fabric","cotton","polyester","gsm","thread","size","wash","color","fit","material","stitching","blend"],
  electronics: ["warranty","watt","voltage","battery","bluetooth","wifi","processor","ram","storage","display","resolution"],
  food:        ["ingredients","calories","protein","expiry","allergen","organic","preservative","shelf","nutrition","grams"],
  pharma:      ["dosage","composition","manufacturer","expiry","prescription","side effects","mg","ml","batch"],
  furniture:   ["material","dimensions","weight","assembly","wood","metal","finish","warranty","capacity"],
  general:     ["quality","durable","material","size","color","use","feature","benefit","specification"],
};

const RED_FLAGS = [
  /best in (the )?world/i, /100% (genuine|authentic|original)/i,
  /guaranteed results/i, /no side effects/i, /miracle/i, /instant cure/i,
];

function countKeywordMatches(text, bank) {
  const lower = text.toLowerCase();
  return bank.filter((kw) => lower.includes(kw)).length;
}
function lexicalDiversity(text) {
  const words = text.toLowerCase().match(/\b\w{3,}\b/g) || [];
  if (!words.length) return 0;
  return Math.min(1, new Set(words).size / words.length + 0.2);
}
function scoreDescriptionCompleteness(d = "") {
  const len = d.trim().length;
  return len===0?0: len<30?0.1: len<80?0.25: len<150?0.4: len<300?0.55: len<500?0.68: 0.8;
}
function scoreTitleQuality(t = "") {
  const w = t.trim().split(/\s+/).length;
  if (!t.trim().length) return 0;
  return w<2?0.1: w<4?0.25: w<7?0.4: 0.5;
}
function scoreKeywordRichness(d = "") {
  if (!d.trim()) return 0;
  const diversity = lexicalDiversity(d);
  const sentences = (d.match(/[.!?]+/g)||[]).length;
  return Math.round((diversity*0.3 + Math.min(1,sentences/4)*0.2)*100)/100;
}
function scoreCategoryTerms(t="",d="",cat="GENERAL") {
  const bank = CATEGORY_KEYWORDS[cat.toLowerCase()] || CATEGORY_KEYWORDS.general;
  const matches = countKeywordMatches(`${t} ${d}`, bank);
  return Math.min(0.4,(matches/3)*0.4);
}
function redFlagPenalty(t="",d="") {
  const text = `${t} ${d}`;
  for (const p of RED_FLAGS) if (p.test(text)) return -0.2;
  return 0;
}

// ─── 1. Description Score (0–1) ────────────────────────────────────────────

export function computeDescriptionScore({ title="", description="", productCategory="GENERAL" }) {
  const raw = scoreDescriptionCompleteness(description)
            + scoreTitleQuality(title)
            + scoreKeywordRichness(description)
            + scoreCategoryTerms(title, description, productCategory)
            + redFlagPenalty(title, description);
  return Math.round(Math.max(0, Math.min(1, raw/2.2))*100)/100;
}

export function computeDescriptionScoreDetailed({ title="", description="", productCategory="GENERAL" }) {
  const descScore  = scoreDescriptionCompleteness(description);
  const titleScore = scoreTitleQuality(title);
  const richScore  = scoreKeywordRichness(description);
  const catScore   = scoreCategoryTerms(title, description, productCategory);
  const penalty    = redFlagPenalty(title, description);
  const raw        = descScore + titleScore + richScore + catScore + penalty;
  const normalized = Math.round(Math.max(0,Math.min(1,raw/2.2))*100)/100;

  const tips = [];
  if (descScore < 0.4)  tips.push("Add a longer, more detailed description (aim for 150+ characters)");
  if (titleScore < 0.4) tips.push("Use a more descriptive title with 4–7 words");
  if (richScore < 0.2)  tips.push("Include more varied keywords and at least 3–4 sentences");
  if (catScore < 0.2)   tips.push(`Add category-specific terms (e.g. ${(CATEGORY_KEYWORDS[productCategory.toLowerCase()]||CATEGORY_KEYWORDS.general).slice(0,3).join(", ")})`);
  if (penalty < 0)      tips.push('Avoid exaggerated claims like "best in world" or "100% guaranteed"');

  return {
    descriptionScore: normalized,
    breakdown: {
      descriptionCompleteness: Math.round(descScore*100)/100,
      titleQuality:            Math.round(titleScore*100)/100,
      keywordRichness:         Math.round(richScore*100)/100,
      categoryTerms:           Math.round(catScore*100)/100,
      redFlagPenalty:          Math.round(penalty*100)/100,
    },
    tips,
  };
}

// ─── 2. Parameter AI Score (0–5) ───────────────────────────────────────────

/**
 * computeParameterAIScore
 * Vendor fills attribute values → scored against admin AI parameters → 0-5 pts
 *
 * @param {object[]} aiParameters  - CategoryAttribute docs with isAIParameter=true
 *                                   fields: code, label, aiLimitValue, aiIntensity, aiInfluence
 * @param {object}   parameterValues - vendor values keyed by attribute code
 */
export function computeParameterAIScore(aiParameters=[], parameterValues={}) {
  if (!aiParameters?.length) return { score: 0, breakdown: [] };

  let totalWeight = 0;
  let totalScore  = 0;
  const breakdown = [];

  for (const param of aiParameters) {
    const { code, label, aiLimitValue: limit, aiIntensity: intensity=5, aiInfluence: influence="positive" } = param;
    const rawValue = parameterValues[code];

    if (!limit || rawValue===undefined || rawValue===null || rawValue==="") {
      breakdown.push({ attributeCode:code, attributeLabel:label, vendorValue:rawValue??null, limitValue:limit, intensity, influence, scoreContribution:0 });
      continue;
    }

    const val = Number(rawValue);
    if (isNaN(val)) {
      breakdown.push({ attributeCode:code, attributeLabel:label, vendorValue:rawValue, limitValue:limit, intensity, influence, scoreContribution:0 });
      continue;
    }

    const normalizedScore = influence==="positive" ? Math.min(val/limit, 1.0) : Math.max(0, 1.0-val/limit);
    const contribution    = normalizedScore * intensity;
    totalScore  += contribution;
    totalWeight += intensity;
    breakdown.push({ attributeCode:code, attributeLabel:label, vendorValue:val, limitValue:limit, intensity, influence, scoreContribution:Math.round(contribution*100)/100 });
  }

  if (!totalWeight) return { score: 0, breakdown };
  return { score: Math.round(Math.min(5,(totalScore/totalWeight)*5)*100)/100, breakdown };
}

// ─── 3. Total Score (0–10) ─────────────────────────────────────────────────

export function computeTotalScore({ parameterAIScore=0, buyerRatingScore=0, returnRateScore=0, descriptionScore=0 }) {
  return Math.round(Math.min(10, Math.max(0, parameterAIScore+buyerRatingScore+returnRateScore+descriptionScore))*100)/100;
}

// ─── 4. Legacy wrappers — backward compat ──────────────────────────────────

export function computeProductAIScore({ title="", description="", productCategory="GENERAL" }) {
  return Math.round(computeDescriptionScore({title,description,productCategory})*2.5*100)/100;
}
export function computeProductAIScoreDetailed({ title="", description="", productCategory="GENERAL" }) {
  const {descriptionScore,breakdown,tips} = computeDescriptionScoreDetailed({title,description,productCategory});
  return { aiScore: Math.round(descriptionScore*2.5*100)/100, breakdown, tips };
}
export function getTotalProductScore(aiScore=0, ratingScore=0) {
  return Math.round(Math.min(5,aiScore+ratingScore)*100)/100;
}