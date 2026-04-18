// backend/src/models/vendor/DeliveryStaffRequest.model.js
import mongoose from "mongoose";

const deliveryStaffRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    // Stage 1: Vendor approves/declines
    status: {
      type: String,
      enum: ["PENDING", "VENDOR_APPROVED", "VENDOR_DECLINED"],
      default: "PENDING",
      index: true,
    },
    vendorNote: String,

    // Stage 2: Admin approves/declines (only after vendor approves)
    adminStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    adminNote: String,

    applicantSnapshot: {
      name: String,
      phone: String,
      email: String,
    },

    // KYC documents uploaded during registration
    aadhaarUrl: { type: String, default: null },
    panUrl:     { type: String, default: null },
  },
  { timestamps: true }
);

deliveryStaffRequestSchema.index({ userId: 1, vendorId: 1 }, { unique: true });

export const DeliveryStaffRequest = mongoose.model(
  "DeliveryStaffRequest",
  deliveryStaffRequestSchema
);