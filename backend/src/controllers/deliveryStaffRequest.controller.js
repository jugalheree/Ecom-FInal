// backend/src/controllers/deliveryStaffRequest.controller.js
import { DeliveryStaffRequest } from "../models/vendor/DeliveryStaffRequest.model.js";
import { VendorDeliveryStaff } from "../models/vendor/VendorDeliveryStaff.model.js";
import { Vendor } from "../models/vendor/Vendor.model.js";
import { Address } from "../models/user/Address.model.js";
import { User } from "../models/auth/User.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";

// PUBLIC: Get vendors in a city (for delivery registration)
export const getVendorsByCity = asyncHandler(async (req, res) => {
  const { city } = req.query;
  if (!city || city.trim().length < 2) throw new ApiError(400, "City is required");

  const cityRegex = new RegExp(city.trim(), "i");

  const matchingAddresses = await Address.find({ city: cityRegex })
    .select("_id userId")
    .lean();

  if (!matchingAddresses.length) {
    return res.status(200).json(new ApiResponse(200, [], "No vendors found in this city"));
  }

  const matchingAddressIds = matchingAddresses.map((a) => a._id);
  const matchingUserIds    = matchingAddresses.map((a) => a.userId?.toString()).filter(Boolean);

  const vendors = await Vendor.find({
    isActive: true,
    $or: [
      { businessAddresses: { $in: matchingAddressIds } },
      { userId: { $in: matchingUserIds } },
    ],
  })
    .select("shopName businessType userId city")
    .lean();

  const seen = new Set();
  const unique = vendors.filter((v) => {
    const key = v._id.toString();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return res.status(200).json(new ApiResponse(200, unique, "Vendors fetched"));
});

// DELIVERY: Submit registration request to a vendor (with Aadhaar + PAN upload)
export const submitDeliveryRequest = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { vendorId } = req.body;

  if (!vendorId) throw new ApiError(400, "vendorId is required");

  // Require KYC documents on first submission
  const aadhaarFile = req.files?.aadhaar?.[0];
  const panFile     = req.files?.pan?.[0];
  if (!aadhaarFile) throw new ApiError(400, "Aadhaar card image is required");
  if (!panFile)     throw new ApiError(400, "PAN card image is required");

  const vendor = await Vendor.findById(vendorId);
  if (!vendor || !vendor.isActive) throw new ApiError(404, "Vendor not found or inactive");

  // Upload docs to Cloudinary
  const [aadhaarUpload, panUpload] = await Promise.all([
    uploadOnCloudinary(aadhaarFile.path),
    uploadOnCloudinary(panFile.path),
  ]);
  if (!aadhaarUpload?.url) throw new ApiError(500, "Aadhaar upload failed");
  if (!panUpload?.url)     throw new ApiError(500, "PAN upload failed");

  const existing = await DeliveryStaffRequest.findOne({ userId, vendorId });
  if (existing) {
    if (existing.status === "VENDOR_APPROVED" && existing.adminStatus === "APPROVED") {
      throw new ApiError(409, "You are already an approved delivery staff member for this vendor");
    }
    if (existing.status === "PENDING") {
      throw new ApiError(409, "You already have a pending request for this vendor. Please wait for the vendor to respond.");
    }
    if (existing.status === "VENDOR_APPROVED" && existing.adminStatus === "PENDING") {
      throw new ApiError(409, "Your request has been approved by the vendor and is awaiting admin approval.");
    }
    // VENDOR_DECLINED or REJECTED — allow re-apply with new docs
    existing.status      = "PENDING";
    existing.adminStatus = "PENDING";
    existing.vendorNote  = undefined;
    existing.adminNote   = undefined;
    existing.aadhaarUrl  = aadhaarUpload.url;
    existing.panUrl      = panUpload.url;
    await existing.save();
    return res.status(200).json(new ApiResponse(200, existing, "Request re-submitted successfully. Waiting for vendor approval."));
  }

  const user = await User.findById(userId).select("name phone email").lean();

  const request = await DeliveryStaffRequest.create({
    userId,
    vendorId,
    applicantSnapshot: { name: user.name, phone: user.phone, email: user.email },
    aadhaarUrl: aadhaarUpload.url,
    panUrl:     panUpload.url,
  });

  return res.status(201).json(new ApiResponse(201, request, "Request submitted. You will be notified once the vendor and admin respond."));
});

// DELIVERY: Get my request status
export const getMyRequestStatus = asyncHandler(async (req, res) => {
  const requests = await DeliveryStaffRequest.find({ userId: req.user._id })
    .populate("vendorId", "shopName businessType")
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json(new ApiResponse(200, requests, "Requests fetched"));
});

// VENDOR: Get all delivery staff requests
export const getVendorPendingRequests = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, "Vendor not found");

  const { status } = req.query;

  const filter = { vendorId: vendor._id };
  if (status && ["PENDING", "VENDOR_APPROVED", "VENDOR_DECLINED"].includes(status)) {
    filter.status = status;
  }

  const requests = await DeliveryStaffRequest.find(filter)
    .sort({ updatedAt: -1 })
    .lean();

  return res.status(200).json(new ApiResponse(200, requests, "Requests fetched"));
});

// VENDOR: Accept or decline a request
// Accepting moves it to admin queue (adminStatus stays PENDING until admin approves)
export const respondToRequest = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, "Vendor not found");

  const { requestId } = req.params;
  const { action, note } = req.body; // action: "ACCEPT" | "DECLINE"

  if (!["ACCEPT", "DECLINE"].includes(action)) throw new ApiError(400, "action must be ACCEPT or DECLINE");

  const request = await DeliveryStaffRequest.findOne({ _id: requestId, vendorId: vendor._id });
  if (!request) throw new ApiError(404, "Request not found");
  if (request.status !== "PENDING") throw new ApiError(400, "Request is already processed by vendor");

  if (action === "DECLINE") {
    request.status    = "VENDOR_DECLINED";
    request.vendorNote = note || "";
    await request.save();
    return res.status(200).json(new ApiResponse(200, request, "Request declined"));
  }

  // ACCEPT — move to admin approval queue, do NOT create VendorDeliveryStaff yet
  request.status     = "VENDOR_APPROVED";
  request.vendorNote = note || "";
  request.adminStatus = "PENDING";
  await request.save();

  return res.status(200).json(new ApiResponse(200, request, "Request approved — now awaiting final admin approval before the staff member is activated."));
});

// ── ADMIN: Get all delivery staff requests pending admin approval ─────────
export const getAdminPendingDeliveryRequests = asyncHandler(async (req, res) => {
  const { filter: filterParam } = req.query; // "pending" | "all"

  const query = filterParam === "all"
    ? {}
    : { status: "VENDOR_APPROVED", adminStatus: "PENDING" };

  const requests = await DeliveryStaffRequest.find(query)
    .populate("userId", "name email phone")
    .populate("vendorId", "shopName businessType")
    .sort({ updatedAt: -1 })
    .lean();

  return res.status(200).json(new ApiResponse(200, requests, "Delivery requests fetched"));
});

// ── ADMIN: Approve a delivery staff request ───────────────────────────────
export const adminApproveDeliveryRequest = asyncHandler(async (req, res) => {
  const { requestId } = req.params;
  const { note } = req.body;

  const request = await DeliveryStaffRequest.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  if (request.status !== "VENDOR_APPROVED") {
    throw new ApiError(400, "Request must be vendor-approved before admin can approve");
  }
  if (request.adminStatus === "APPROVED") {
    throw new ApiError(400, "Request is already approved");
  }

  request.adminStatus = "APPROVED";
  request.adminNote   = note || "";
  await request.save();

  // Now activate the delivery staff member
  const existingStaff = await VendorDeliveryStaff.findOne({
    vendorId: request.vendorId,
    userId: request.userId,
  });

  if (!existingStaff) {
    await VendorDeliveryStaff.create({
      vendorId: request.vendorId,
      userId:   request.userId,
      name:     request.applicantSnapshot.name,
      phone:    request.applicantSnapshot.phone,
      email:    request.applicantSnapshot.email,
      isActive: true,
    });
  } else {
    existingStaff.isActive = true;
    await existingStaff.save();
  }

  return res.status(200).json(new ApiResponse(200, request, "Delivery staff approved and activated successfully."));
});

// ── ADMIN: Reject a delivery staff request ────────────────────────────────
export const adminRejectDeliveryRequest = asyncHandler(async (req, res) => {
  const { requestId } = req.params;
  const { note } = req.body;

  const request = await DeliveryStaffRequest.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  if (request.adminStatus === "APPROVED") {
    throw new ApiError(400, "Cannot reject an already approved request");
  }

  request.adminStatus = "REJECTED";
  request.adminNote   = note || "";
  // Reset vendor approval so applicant must re-apply from scratch
  request.status = "VENDOR_DECLINED";
  await request.save();

  return res.status(200).json(new ApiResponse(200, request, "Delivery staff request rejected."));
});