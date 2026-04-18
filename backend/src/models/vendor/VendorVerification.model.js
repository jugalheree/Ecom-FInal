import mongoose from "mongoose";

const vendorVerificationSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true },

    documents: [String],

    // Structured doc metadata: [{url, label}] where label is aadhaar|pan|shopLicence|other
    docMeta: [
      {
        url: { type: String, required: true },
        label: { type: String, enum: ["aadhaar", "pan", "shopLicence", "other"], default: "other" },
      },
    ],
    status: {
      type: String,
      enum: ["PENDING", "VERIFIED", "REJECTED"],
      default: "PENDING",
    },

    adminRemark: String,
    verifiedBy: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User" 
    },
  },
  { timestamps: true }
);

export const VendorVerification = mongoose.model(
  "VendorVerification",
  vendorVerificationSchema
);
