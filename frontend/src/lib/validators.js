/**
 * validators.js
 *
 * Central Zod schemas for all major forms in the app.
 * Schemas are defined once and cached (module-level singletons) —
 * importing the same schema multiple times never re-creates the object.
 *
 * Usage:
 *   import { loginSchema, addProductSchema } from "../lib/validators";
 *   const result = loginSchema.safeParse(formData);
 *   if (!result.success) { result.error.flatten().fieldErrors ... }
 */

import { z } from "zod";

// ─── Helpers ────────────────────────────────────────────────────────────────

const requiredString = (label) =>
  z.string({ required_error: `${label} is required` }).min(1, `${label} is required`).trim();

const phone = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number");

const pincode = z
  .string()
  .regex(/^\d{6}$/, "Pincode must be 6 digits");

// ─── Auth Schemas ────────────────────────────────────────────────────────────

/** Login form */
export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: requiredString("Password").min(6, "Password must be at least 6 characters"),
});

/** Register form */
export const registerSchema = z
  .object({
    name:            requiredString("Name").min(2, "Name must be at least 2 characters"),
    email:           z.string().email("Enter a valid email address"),
    phone:           phone,
    password:        requiredString("Password").min(8, "Password must be at least 8 characters"),
    confirmPassword: requiredString("Confirm password"),
    role:            z.enum(["BUYER", "VENDOR"], { required_error: "Select a role" }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

/** Forgot password */
export const forgotPasswordSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

/** Reset password */
export const resetPasswordSchema = z
  .object({
    password:        requiredString("Password").min(8, "Password must be at least 8 characters"),
    confirmPassword: requiredString("Confirm password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

// ─── Address Schema ──────────────────────────────────────────────────────────

export const addressSchema = z.object({
  label:    z.string().optional(),
  street:   requiredString("Street address"),
  area:     requiredString("Area / locality"),
  city:     requiredString("City"),
  state:    requiredString("State"),
  pincode:  pincode,
  country:  z.string().default("India"),
  isDefault: z.boolean().optional(),
});

// ─── Product Schemas ─────────────────────────────────────────────────────────

/** Add / Edit product — Step 1 (core details) */
export const productDetailsSchema = z.object({
  title: requiredString("Product title")
    .min(5, "Title must be at least 5 characters")
    .max(200, "Title is too long"),
  description: requiredString("Description")
    .min(20, "Description must be at least 20 characters")
    .max(5000, "Description is too long"),
  price: z
    .number({ invalid_type_error: "Price must be a number" })
    .positive("Price must be greater than 0")
    .max(10_000_000, "Price seems too high"),
  stock: z
    .number({ invalid_type_error: "Stock must be a number" })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be negative"),
  categoryId: requiredString("Category"),
  saleType: z.enum(["B2C", "B2B", "BOTH"]).default("B2C"),
  minDeliveryDays: z.number().int().min(1).max(30).optional(),
  maxDeliveryDays: z.number().int().min(1).max(60).optional(),
  vendorDiscountPercent: z.number().min(0).max(90).optional(),
  minStockAlert: z.number().int().min(0).optional(),
}).refine(
  (d) => !d.minDeliveryDays || !d.maxDeliveryDays || d.maxDeliveryDays >= d.minDeliveryDays,
  { message: "Max delivery days must be ≥ min delivery days", path: ["maxDeliveryDays"] }
);

// ─── Vendor Setup Schemas ────────────────────────────────────────────────────

export const vendorProfileSchema = z.object({
  shopName:       requiredString("Shop name").min(3, "Shop name too short"),
  businessType:   z.string().min(1, "Business type is required"),
  description:    z.string().max(1000, "Description too long").optional(),
  phone:          phone.optional().or(z.literal("")),
  email:          z.string().email("Enter a valid business email").optional().or(z.literal("")),
  gstin:          z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Enter a valid GSTIN")
    .optional()
    .or(z.literal("")),
});

export const vendorSetupProfileSchema = z
  .object({
    vendorType: z.enum(["SOLO", "ORGANIZATION"]),
    shopName: requiredString("Shop name").min(3, "Shop name too short"),
    businessType: requiredString("Business type"),
    panNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Enter a valid PAN number"),
    gstNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid GST number")
      .optional()
      .or(z.literal("")),
    orgOwnerName: z.string().optional(),
    orgOwnerPhone: z.string().optional(),
    freeDeliveryDistanceKm: z.coerce.number().min(0, "Free delivery distance cannot be negative").max(100, "Distance seems too high"),
    deliveryChargePerKm: z.coerce.number().min(0, "Delivery charge cannot be negative").max(10000, "Delivery charge seems too high"),
  })
  .superRefine((d, ctx) => {
    if (d.vendorType === "ORGANIZATION") {
      if (!d.orgOwnerName?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["orgOwnerName"], message: "Owner name is required for organizations" });
      }
      if (!/^\d{10}$/.test((d.orgOwnerPhone || "").trim())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["orgOwnerPhone"], message: "Enter a valid 10-digit owner phone number" });
      }
    }
  });

export const vendorAddressSchema = z.object({
  buildingNameOrNumber: requiredString("Building / shop number"),
  area: requiredString("Area"),
  city: requiredString("City"),
  state: requiredString("State"),
  pincode,
});

// ─── Order / Checkout Schemas ────────────────────────────────────────────────

export const checkoutContactSchema = z.object({
  name: requiredString("Full name").min(2, "Name must be at least 2 characters"),
  phone,
  paymentMethod: z.enum(["TRADE_WALLET", "COD", "UPI"]).default("TRADE_WALLET"),
});

export const checkoutAddressSchema = addressSchema;

export const couponSchema = z.object({
  code: requiredString("Coupon code")
    .min(3, "Coupon code too short")
    .max(20, "Coupon code too long")
    .toUpperCase(),
});

export const payoutRequestSchema = z.object({
  amount: z.coerce.number().positive("Enter a valid amount").min(100, "Minimum payout is 100"),
  available: z.coerce.number().min(0),
}).refine((d) => d.amount <= d.available, {
  message: "Amount cannot exceed available balance",
  path: ["amount"],
});

export const bankAccountSchema = z.object({
  bankName: requiredString("Bank name"),
  accountHolderName: requiredString("Account holder name"),
  accountNumber: requiredString("Account number").min(6, "Account number is too short").max(30, "Account number is too long"),
  ifscCode: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC code (e.g. SBIN0001234)"),
});

export const disputeSchema = z.object({
  orderId: requiredString("Order"),
  reason: requiredString("Reason"),
  description: z.string().max(1000, "Description is too long").optional().or(z.literal("")),
  amount: z.union([z.literal(""), z.coerce.number().positive("Claim amount must be greater than 0")]).optional(),
});

export const emailOtpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
});

export const reviewSchema = z.object({
  stars: z.coerce.number().min(1, "Please select a star rating").max(5),
  review: requiredString("Review").min(3, "Please write a brief review").max(500, "Review is too long"),
});

export const profileSchema = z.object({
  name: requiredString("Name").min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
  phone: phone.optional().or(z.literal("")),
});

export const passwordChangeSchema = z.object({
  currentPassword: requiredString("Current password"),
  newPassword: requiredString("New password").min(8, "Password must be at least 8 characters"),
  confirmPassword: requiredString("Confirm password"),
}).refine((d) => d.newPassword === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export const advancedOrderSchema = checkoutContactSchema.extend({
  advancedOrderType: z.enum(["SCHEDULED", "INTERVAL"]),
  scheduledDate: z.string().optional(),
  intervalDays: z.coerce.number().int().min(1, "Interval must be at least 1 day").optional(),
  maxOccurrences: z.coerce.number().int().min(1, "At least one delivery is required").max(365, "Number of deliveries must be 365 or less").optional(),
}).superRefine((d, ctx) => {
  if (d.advancedOrderType === "SCHEDULED" && !d.scheduledDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["scheduledDate"], message: "Please select a delivery date" });
  }
  if (d.advancedOrderType === "INTERVAL") {
    if (!d.intervalDays) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["intervalDays"], message: "Please choose the delivery interval" });
    }
    if (!d.maxOccurrences) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["maxOccurrences"], message: "Please choose the number of deliveries" });
    }
  }
});

export const adminCouponSchema = z.object({
  code: requiredString("Coupon code").min(3, "Coupon code too short").max(20, "Coupon code too long"),
  description: z.string().max(200, "Description is too long").optional().or(z.literal("")),
  discountType: z.enum(["PERCENT", "FLAT"]),
  discountValue: z.coerce.number().positive("Discount value is required"),
  minOrderValue: z.union([z.literal(""), z.coerce.number().min(0, "Minimum order cannot be negative")]).optional(),
  maxDiscount: z.union([z.literal(""), z.coerce.number().min(0, "Max discount cannot be negative")]).optional(),
  usageLimit: z.union([z.literal(""), z.coerce.number().int("Usage limit must be a whole number").positive("Usage limit must be greater than 0")]).optional(),
  expiresAt: z.string().optional().or(z.literal("")),
}).superRefine((d, ctx) => {
  if (d.discountType === "PERCENT" && Number(d.discountValue) > 100) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discountValue"], message: "Percentage discount cannot exceed 100" });
  }
});

export const adminCategorySchema = z.object({
  name: requiredString("Category name").min(2, "Category name is too short"),
  description: z.string().max(300, "Description is too long").optional().or(z.literal("")),
  parentCategory: z.string().optional().or(z.literal("")),
  isLeaf: z.boolean().optional(),
});

export const adminAttributeSchema = z.object({
  code: requiredString("Attribute code").min(2, "Attribute code is too short"),
  label: requiredString("Display label"),
  dataType: z.enum(["string", "number", "boolean", "enum"]),
  options: z.string().optional().or(z.literal("")),
  unit: z.string().optional().or(z.literal("")),
  required: z.boolean().optional(),
  isFilterable: z.boolean().optional(),
  isAIParameter: z.boolean().optional(),
  aiIntensity: z.coerce.number().min(1).max(10).optional(),
  aiLimitValue: z.union([z.literal(""), z.coerce.number().positive("AI limit must be greater than 0")]).optional(),
  aiInfluence: z.enum(["positive", "negative"]).optional(),
}).superRefine((d, ctx) => {
  if (d.dataType === "enum" && !d.options?.split(",").map((s) => s.trim()).filter(Boolean).length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: "Please add at least one option" });
  }
  if (d.isAIParameter && d.dataType !== "number") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dataType"], message: "AI parameters must use Number data type" });
  }
  if (d.isAIParameter && !d.aiLimitValue) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["aiLimitValue"], message: "AI parameters require a positive limit value" });
  }
});

// ─── Return Request Schema ───────────────────────────────────────────────────

export const returnRequestSchema = z.object({
  reason: requiredString("Return reason"),
  description: z.string().max(500, "Description too long").optional(),
  quantity: z
    .number({ invalid_type_error: "Quantity must be a number" })
    .int()
    .positive("Quantity must be at least 1"),
});

// ─── Refund Schema ───────────────────────────────────────────────────────────

export const refundSchema = z.object({
  refundAmount: z
    .number({ invalid_type_error: "Refund amount must be a number" })
    .positive("Refund amount must be greater than 0"),
  refundMethod: z.enum(["WALLET", "ORIGINAL"]).default("WALLET"),
});

// ─── Validation Cache ────────────────────────────────────────────────────────
/**
 * validateWithCache(schema, data)
 *
 * Thin wrapper that runs safeParse and returns a normalised result.
 * Results are NOT cached by data (that would be a memory leak) — only
 * the schema objects themselves are module-level singletons (true caching).
 *
 * Returns: { success: boolean, data?: T, errors?: Record<string, string[]> }
 */
export function validateWithCache(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const errors = result.error.flatten().fieldErrors;
  return { success: false, errors };
}

/**
 * getFieldError(errors, field)
 * Returns the first error message for a field, or undefined.
 */
export function getFieldError(errors, field) {
  return errors?.[field]?.[0];
}
