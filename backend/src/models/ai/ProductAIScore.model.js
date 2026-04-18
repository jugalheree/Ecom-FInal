import mongoose from "mongoose";

/**
 * ProductAIScore — stores full breakdown of the 10-point product rating.
 *
 * Total = 10 pts:
 *   parameterAIScore  0-5   (vendor attribute values vs admin AI params)
 *   buyerRatingScore  0-3   (buyer 1-5 stars scaled to 0-3)
 *   returnRateScore   0-2   (lower returns = higher score)
 *   descriptionScore  0-1   (description quality, rescaled from 0-2.5 → 0-1)
 */
const productAIScoreSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, unique: true },

    parameterAIScore:  { type: Number, default: 0, min: 0, max: 5 },
    buyerRatingScore:  { type: Number, default: 3, min: 0, max: 3 },
    returnRateScore:   { type: Number, default: 2, min: 0, max: 2 },
    descriptionScore:  { type: Number, default: 0, min: 0, max: 1 },
    totalScore:        { type: Number, default: 0, min: 0, max: 10 },

    // Which AI-parameter attributes contributed to parameterAIScore
    parameterBreakdown: [
      {
        attributeCode:     String,
        attributeLabel:    String,
        vendorValue:       mongoose.Schema.Types.Mixed,
        limitValue:        Number,
        intensity:         Number,
        influence:         String,
        scoreContribution: Number,
      }
    ],

    // Description quality sub-scores
    descriptionBreakdown: {
      descriptionCompleteness: { type: Number, default: 0 },
      titleQuality:            { type: Number, default: 0 },
      keywordRichness:         { type: Number, default: 0 },
      categoryTerms:           { type: Number, default: 0 },
      redFlagPenalty:          { type: Number, default: 0 },
    },

    avgBuyerStars:      { type: Number, default: 0 },
    totalBuyerRatings:  { type: Number, default: 0 },
    returnRatio:        { type: Number, default: 0 },

    tips: [String],
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

productAIScoreSchema.index({ productId: 1 });

export const ProductAIScore = mongoose.model("ProductAIScore", productAIScoreSchema);