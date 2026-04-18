import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import {
  recomputeProductScore, recomputeBuyerScore, recomputeVendorScore,
} from "../controllers/scoreComputation.controller.js";
import { ProductAIScore } from "../models/ai/ProductAIScore.model.js";
import { CategoryAttribute } from "../models/product/CategoryAttribute.js";
import { computeParameterAIScore, computeDescriptionScoreDetailed, computeTotalScore } from "../utils/aiScoring.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const router = Router();

// GET /api/scores/product/:productId/breakdown — full breakdown for frontend display
router.get("/product/:productId/breakdown", asyncHandler(async (req, res) => {
  const score = await ProductAIScore.findOne({ productId: req.params.productId }).lean();
  return res.status(200).json(new ApiResponse(200, score || null, "Score breakdown fetched"));
}));

// POST /api/scores/preview — live preview while vendor types title/description
// Now also accepts parameterValues + categoryId to preview parameter AI score
router.post("/preview", asyncHandler(async (req, res) => {
  const { title="", description="", productCategory="GENERAL", parameterValues={}, categoryId } = req.body;

  // Description score preview
  const { descriptionScore, breakdown, tips } = computeDescriptionScoreDetailed({ title, description, productCategory });

  // Parameter AI score preview (if categoryId provided)
  let parameterAIScore = 0;
  let paramBreakdown   = [];
  let aiParams         = [];

  if (categoryId) {
    aiParams = await CategoryAttribute.find({
      categoryId, isAIParameter: true, isActive: true,
    }).select("code label aiLimitValue aiIntensity aiInfluence unit").lean();

    if (aiParams.length > 0 && Object.keys(parameterValues).length > 0) {
      const result = computeParameterAIScore(aiParams, parameterValues);
      parameterAIScore = result.score;
      paramBreakdown   = result.breakdown;
    }
  }

  const totalScore = computeTotalScore({ parameterAIScore, buyerRatingScore: 0, returnRateScore: 0, descriptionScore });

  return res.status(200).json(new ApiResponse(200, {
    descriptionScore,
    parameterAIScore,
    totalScorePreview: totalScore,
    breakdown,
    parameterBreakdown: paramBreakdown,
    aiParameters: aiParams,
    tips,
    // Legacy field for backward compat
    aiScore: Math.round(descriptionScore * 2.5 * 100) / 100,
  }, "Score preview"));
}));

// Admin / internal triggers
router.post("/product/:productId", verifyJWT, authorizeRoles("ADMIN"), recomputeProductScore);
router.post("/buyer/:buyerId",     verifyJWT, authorizeRoles("ADMIN"), recomputeBuyerScore);
router.post("/vendor/:vendorId",   verifyJWT, authorizeRoles("ADMIN"), recomputeVendorScore);

export default router;