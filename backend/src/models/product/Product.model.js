import mongoose from "mongoose";

// Clothing standard sizes
const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "FREE SIZE",
  "28", "30", "32", "34", "36", "38", "40", "42", "44", "46"];

const productSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },

    title: { type: String, required: true, trim: true },
    slug:  { type: String, required: true, lowercase: true },
    description: { type: String },

    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },

    minStockAlert: { type: Number, default: 5, min: 0 },

    saleType:    { type: String, enum: ["B2C", "B2B", "BOTH"], default: "B2C" },
    minOrderQty: { type: Number, default: 1 },
    maxOrderQty: { type: Number },
    gstRequired: { type: Boolean, default: false },

    bulkDiscountEnabled: { type: Boolean, default: false },
    bulkPricingTiers: {
      type: [{ minQty: { type: Number, required: true, min: 1 }, discountPercent: { type: Number, required: true, min: 0, max: 100 } }],
      default: [],
    },

    vendorDiscountPercent:   { type: Number, default: 0, min: 0, max: 100 },
    festivalDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    minDeliveryDays: { type: Number, required: true },
    maxDeliveryDays: { type: Number, required: true },

    manufacturingDate: { type: Date, default: null },
    expiryDate:        { type: Date, default: null },
    hasExpiry:         { type: Boolean, default: false },
    clothingSizes:     { type: [String], enum: CLOTHING_SIZES, default: [] },
    productStandards:  { type: mongoose.Schema.Types.Mixed, default: {} },
    productCategory:   { type: String, default: "GENERAL" },

    // ── 10-point Rating System ─────────────────────────────────────────────
    // parameterAIScore  0–5   (AI model: vendor attribute values vs admin AI params)
    // buyerRatingScore  0–3   (buyer stars 1-5 → scaled to 0-3)
    // returnRateScore   0–2   (lower return rate = higher score)
    // descriptionScore  0–1   (description quality AI, rescaled from 0-2.5 → 0-1)
    // totalScore        0–10  (sum of all four)
    parameterAIScore: { type: Number, default: 0, min: 0, max: 5 },
    buyerRatingScore: { type: Number, default: 0, min: 0, max: 3 },
    returnRateScore:  { type: Number, default: 0, min: 0, max: 2 },
    descriptionScore: { type: Number, default: 0, min: 0, max: 1 },
    totalScore:       { type: Number, default: 0, min: 0, max: 10 },

    // Legacy fields — kept for backward compat
    aiScore:     { type: Number, default: 0 },
    ratingScore: { type: Number, default: 0, min: 0, max: 2.5 },

    // Vendor-filled attribute values (keyed by attribute code)
    parameterValues: { type: mongoose.Schema.Types.Mixed, default: {} },

    isApproved:     { type: Boolean, default: false },
    approvalStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
    adminRemark:    { type: String },
    isActive:       { type: Boolean, default: true },
  },
  { timestamps: true }
);

productSchema.index({ title: "text", description: "text" });
productSchema.index({ categoryId: 1 });
productSchema.index({ vendorId: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ approvalStatus: 1 });
productSchema.index({ isActive: 1 });
productSchema.index({ stock: 1 });
productSchema.index({ title: 1 });
productSchema.index({ expiryDate: 1 });
productSchema.index({ totalScore: -1 });

export const Product = mongoose.model("Product", productSchema);