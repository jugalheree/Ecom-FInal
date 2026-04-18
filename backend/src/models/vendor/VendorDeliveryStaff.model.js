// backend/src/models/vendor/VendorDeliveryStaff.model.js
import mongoose from "mongoose";

const vendorDeliveryStaffSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, // linked user account
    name: String,
    phone: String,
    email: String,
    isActive: { type: Boolean, default: true },
    totalDeliveries: { type: Number, default: 0 },
    activeDeliveries: { type: Number, default: 0 },
    delayedDeliveries: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const VendorDeliveryStaff = mongoose.model(
  "VendorDeliveryStaff",
  vendorDeliveryStaffSchema
);