import mongoose from "mongoose";

// ── Delivery Schedule sub-document ─────────────────────────────────────────
const deliveryScheduleSchema = new mongoose.Schema(
  {
    occurrenceNumber: { type: Number, required: true },
    scheduledDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "DELIVERED", "FAILED", "SKIPPED"],
      default: "PENDING",
    },
    deliveredAt: Date,
    failReason: String,
    notes: String,
  },
  { _id: true, timestamps: true }
);

// ── Partial Payment sub-document ────────────────────────────────────────────
const partialPaymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true },
    paidAt: { type: Date, default: Date.now },
    method: { type: String, enum: ["TRADE_WALLET", "COD"], default: "TRADE_WALLET" },
    note: String,
  },
  { _id: true }
);

// ── AdvancedOrder Schema ─────────────────────────────────────────────────────
const advancedOrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // ── Order Type ──────────────────────────────────────────────────────────
    orderType: {
      type: String,
      enum: ["SCHEDULED", "INTERVAL"],
      required: true,
    },

    // ── Advance / Scheduled Date (for SCHEDULED type) ────────────────────
    scheduledDate: {
      type: Date,
      index: true,
    },

    // ── Interval / Recurring settings (for INTERVAL type) ────────────────
    isRecurring: { type: Boolean, default: false },

    recurringIntervalDays: {
      type: Number,
      validate: {
        validator: function (value) {
          if (this.isRecurring) return value && value > 0;
          return true;
        },
        message: "Valid recurring interval (days) is required for recurring orders",
      },
    },

    // Total occurrences buyer wants (e.g. 10 times)
    maxOccurrences: {
      type: Number,
      min: [1, "Must have at least 1 occurrence"],
    },

    executionCount: { type: Number, default: 0 },
    nextExecutionDate: { type: Date, index: true },
    lastExecutedAt: Date,

    // ── Delivery Schedules ──────────────────────────────────────────────────
    deliverySchedules: [deliveryScheduleSchema],

    // ── Vendor Approval ─────────────────────────────────────────────────────
    vendorApprovalStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
    },
    vendorApprovedAt: Date,
    vendorRejectedAt: Date,
    vendorRejectionReason: String,

    // ── Payment Tracking ─────────────────────────────────────────────────────
    totalOrderValue: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    remainingAmount: { type: Number, default: 0 },
    partialPayments: [partialPaymentSchema],

    // ── Stock Reservation ────────────────────────────────────────────────────
    stockReserved: { type: Boolean, default: false },

    // ── Lifecycle Status ─────────────────────────────────────────────────────
    status: {
      type: String,
      enum: [
        "PENDING_APPROVAL",
        "APPROVED",
        "SCHEDULED",
        "ACTIVE",
        "PROCESSING",
        "PARTIALLY_DELIVERED",
        "COMPLETED",
        "FAILED",
        "CANCELLED",
      ],
      default: "PENDING_APPROVAL",
    },

    cancellationReason: String,
    cancelledAt: Date,
    cancelledBy: { type: String, enum: ["BUYER", "VENDOR", "SYSTEM"] },

    isActive: { type: Boolean, default: true, index: true },

    // Min delivery days from vendor's product (enforced at creation)
    minVendorDeliveryDays: { type: Number, default: 1 },
  },
  { timestamps: true }
);

advancedOrderSchema.index({ status: 1, isActive: 1 });
advancedOrderSchema.index({ nextExecutionDate: 1, isActive: 1 });
advancedOrderSchema.index({ userId: 1, createdAt: -1 });

export const AdvancedOrder = mongoose.model("AdvancedOrder", advancedOrderSchema);
