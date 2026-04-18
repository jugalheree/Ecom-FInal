// backend/src/controllers/deliveryAssignment.controller.js
import { DeliveryAssignment } from "../models/order/DeliveryAssignment.model.js";
import { Order } from "../models/order/Order.model.js";
import { User } from "../models/auth/User.model.js";
import { Vendor } from "../models/vendor/Vendor.model.js";
import { VendorDeliveryStaff } from "../models/vendor/VendorDeliveryStaff.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import mongoose from "mongoose";

// ── Admin: Get all delivery staff ─────────────────────────────────────────
export const getDeliveryStaff = asyncHandler(async (req, res) => {
  const staff = await User.find({ role: "EMPLOYEE", isActive: true, isBlocked: false })
    .select("name email phone lastLoginAt")
    .lean();

  const counts = await DeliveryAssignment.aggregate([
    { $match: { status: { $in: ["ASSIGNED","ACCEPTED","PICKED_UP","OUT_FOR_DELIVERY"] }, deliveryPersonId: { $ne: null } } },
    { $group: { _id: "$deliveryPersonId", active: { $sum: 1 } } },
  ]);
  const countMap = {};
  counts.forEach(c => { if (c._id) countMap[c._id.toString()] = c.active; });

  const result = staff.map(s => ({ ...s, activeDeliveries: countMap[s._id.toString()] || 0 }));
  return res.status(200).json(new ApiResponse(200, result, "Delivery staff fetched"));
});

// ── Admin: Assign order to delivery person ───────────────────────────────
export const assignDelivery = asyncHandler(async (req, res) => {
  const { orderId, deliveryPersonId } = req.body;

  if (!mongoose.Types.ObjectId.isValid(orderId) || !mongoose.Types.ObjectId.isValid(deliveryPersonId)) {
    throw new ApiError(400, "Invalid order or delivery person ID");
  }

  const [order, deliveryPerson] = await Promise.all([
    Order.findById(orderId),
    User.findOne({ _id: deliveryPersonId, role: "EMPLOYEE", isActive: true }),
  ]);

  if (!order) throw new ApiError(404, "Order not found");
  if (!deliveryPerson) throw new ApiError(404, "Delivery person not found");

  if (["DELIVERED","CANCELLED","REFUNDED"].includes(order.orderStatus)) {
    throw new ApiError(400, "Cannot assign a completed or cancelled order");
  }

  const existing = await DeliveryAssignment.findOne({ orderId, status: { $nin: ["FAILED","REASSIGNED"] } });
  if (existing) { existing.status = "REASSIGNED"; await existing.save(); }

  const vendorId = order.items?.[0]?.vendorId;
  const assignment = await DeliveryAssignment.create({
    orderId, deliveryPersonId, vendorId, status: "ASSIGNED", assignedBy: req.user._id,
    deliveryNotes: [{ message: `Order assigned to ${deliveryPerson.name} by admin`, status: "ASSIGNED", visibleToVendor: true, visibleToBuyer: false }],
  });

  order.deliveryTracking.push({ status: "PROCESSING", message: `Delivery partner assigned: ${deliveryPerson.name}`, timestamp: new Date() });
  await order.save();

  return res.status(201).json(new ApiResponse(201, assignment, "Order assigned to delivery person"));
});

// ── Vendor: Assign order to their staff member (linked User account) ─────
export const assignDeliveryByVendor = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  const { orderId, staffId } = req.body;
  if (!mongoose.Types.ObjectId.isValid(orderId) || !mongoose.Types.ObjectId.isValid(staffId))
    throw new ApiError(400, "Invalid order or staff ID");

  const [order, staff] = await Promise.all([
    Order.findById(orderId),
    VendorDeliveryStaff.findOne({ _id: staffId, vendorId: vendor._id, isActive: true }),
  ]);
  if (!order) throw new ApiError(404, "Order not found");
  if (!staff) throw new ApiError(404, "Delivery staff not found or inactive");

  const existing = await DeliveryAssignment.findOne({ orderId, status: { $nin: ["FAILED","REASSIGNED"] } });
  if (existing) { existing.status = "REASSIGNED"; await existing.save(); }

  // Use the staff's linked userId as deliveryPersonId so they can see it in their dashboard
  const deliveryPersonId = staff.userId || staff._id;

  const assignment = await DeliveryAssignment.create({
    orderId,
    deliveryPersonId,
    vendorStaffSnapshot: { name: staff.name, phone: staff.phone },
    vendorId: vendor._id,
    status: "ASSIGNED",
    assignedBy: req.user._id,
    deliveryNotes: [{ message: `Order assigned to ${staff.name} by vendor`, status: "ASSIGNED", visibleToVendor: true, visibleToBuyer: false }],
  });

  await VendorDeliveryStaff.findByIdAndUpdate(staffId, { $inc: { activeDeliveries: 1 } });
  order.deliveryTracking.push({ status: "PROCESSING", message: `Delivery partner assigned: ${staff.name}`, timestamp: new Date() });
  await order.save();

  return res.status(201).json(new ApiResponse(201, assignment, "Order assigned to delivery staff"));
});

// ── Delivery: Get my assigned orders ────────────────────────────────────
export const getMyAssignments = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = { deliveryPersonId: req.user._id };
  if (status) filter.status = status;
  else filter.status = { $nin: ["REASSIGNED"] };

  const assignments = await DeliveryAssignment.find(filter)
    .sort({ updatedAt: -1 })
    .populate({
      path: "orderId",
      select: "orderNumber totalAmount orderStatus deliveryAddress deliveryTracking paymentStatus createdAt items deliveryOtp",
      populate: [
        { path: "buyerId", select: "name phone" },
        { path: "items.productId", select: "title" },
      ],
    })
    .populate({ path: "vendorId", select: "shopName phone" })
    .lean();

  return res.status(200).json(new ApiResponse(200, assignments, "Assignments fetched"));
});

// ── Delivery: Update status (including RETURN_PICKUP) ────────────────────
export const updateAssignmentStatus = asyncHandler(async (req, res) => {
  const { assignmentId } = req.params;
  const { status, message, failReason } = req.body;

  const VALID_TRANSITIONS = {
    ASSIGNED:         ["ACCEPTED"],
    ACCEPTED:         ["PICKED_UP"],
    PICKED_UP:        ["OUT_FOR_DELIVERY"],
    OUT_FOR_DELIVERY: ["DELIVERED", "FAILED", "RETURN_PICKUP"],
    RETURN_PICKUP:    ["RETURN_DELIVERED"],   // picked up return from buyer
  };

  if (!mongoose.Types.ObjectId.isValid(assignmentId)) throw new ApiError(400, "Invalid assignment ID");

  const assignment = await DeliveryAssignment.findOne({
    _id: assignmentId,
    deliveryPersonId: req.user._id,
  }).populate("orderId");

  if (!assignment) throw new ApiError(404, "Assignment not found or not assigned to you");

  const allowed = VALID_TRANSITIONS[assignment.status];
  if (!allowed || !allowed.includes(status)) {
    throw new ApiError(400, `Cannot transition from ${assignment.status} to ${status}. Allowed: ${allowed?.join(", ") || "none"}`);
  }

  // 🔐 OTP gate — delivery person must verify OTP before marking delivered
  if (status === "DELIVERED") {
    const order = assignment.orderId;
    if (order?.deliveryOtp?.code && !order.deliveryOtp.verified) {
      throw new ApiError(
        400,
        "OTP not verified. Please ask the buyer for their 4-digit delivery OTP and verify it first."
      );
    }
  }

  assignment.status = status;

  const defaultNote = {
    ACCEPTED:         "Delivery partner accepted the order",
    PICKED_UP:        `Package picked up from vendor at ${new Date().toLocaleTimeString("en-IN")}`,
    OUT_FOR_DELIVERY: "Out for delivery — arriving soon",
    DELIVERED:        "Order delivered successfully",
    FAILED:           failReason || "Delivery attempt failed",
    RETURN_PICKUP:    "Return package picked up from buyer",
    RETURN_DELIVERED: "Return package delivered back to vendor",
  }[status];

  const note = message || defaultNote;

  if (status === "PICKED_UP")        assignment.pickedUpAt  = new Date();
  if (status === "DELIVERED")        assignment.deliveredAt = new Date();
  if (status === "FAILED") {
    assignment.failedAt   = new Date();
    assignment.failReason = failReason || "Delivery failed";
    assignment.attemptCount += 1;
  }

  assignment.deliveryNotes.push({
    message: note, status,
    visibleToVendor: ["PICKED_UP","OUT_FOR_DELIVERY","DELIVERED","FAILED","RETURN_PICKUP","RETURN_DELIVERED"].includes(status),
    visibleToBuyer: true,
    timestamp: new Date(),
  });

  // Sync order status
  const order = assignment.orderId;
  if (order) {
    const trackStatusMap = {
      PICKED_UP:        "PICKED_UP",
      OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
      DELIVERED:        "DELIVERED",
      RETURN_PICKUP:    "RETURN_PICKED_UP",
    };
    if (trackStatusMap[status]) {
      order.orderStatus = trackStatusMap[status];
      order.deliveryTracking.push({ status: trackStatusMap[status], message: note, timestamp: new Date() });
      if (status === "DELIVERED") {
        order.items.forEach(item => { if (item.status !== "CANCELLED") { item.status = "DELIVERED"; item.deliveredAt = new Date(); } });
      }
      await order.save();
    }
  }

  await assignment.save();

  // ── Sync VendorDeliveryStaff counters ──────────────────────────────────
  // On terminal states (DELIVERED, FAILED, RETURN_DELIVERED) decrement
  // activeDeliveries and increment totalDeliveries on the staff record.
  if (["DELIVERED", "FAILED", "RETURN_DELIVERED"].includes(status) && assignment.vendorId) {
    try {
      await VendorDeliveryStaff.findOneAndUpdate(
        { vendorId: assignment.vendorId, userId: req.user._id },
        {
          $inc: {
            activeDeliveries: -1,
            ...(status === "DELIVERED" ? { totalDeliveries: 1 } : {}),
          },
        }
      );
    } catch { /* non-fatal — counters are cosmetic */ }
  }

  return res.status(200).json(new ApiResponse(200, assignment, "Status updated successfully"));
});

// ── Vendor: See delivery notes for their orders ──────────────────────────
export const getVendorDeliveryUpdates = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id }).lean();
  if (!vendor) throw new ApiError(404, "Vendor not found");

  const assignments = await DeliveryAssignment.find({ vendorId: vendor._id })
    .sort({ updatedAt: -1 })
    .limit(20)
    .populate({ path: "orderId", select: "orderNumber totalAmount orderStatus deliveryAddress" })
    .populate({ path: "deliveryPersonId", select: "name phone" })
    .lean();

  const result = assignments.map(a => ({
    ...a,
    deliveryNotes: a.deliveryNotes.filter(n => n.visibleToVendor),
  }));

  return res.status(200).json(new ApiResponse(200, result, "Delivery updates fetched"));
});

// ── Vendor: Get all assignments for their orders ─────────────────────────
export const getVendorDeliveryAssignments = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  const assignments = await DeliveryAssignment.find({ vendorId: vendor._id })
    .populate("orderId", "orderNumber totalAmount orderStatus deliveryAddress")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const hydrated = assignments.map((a) => ({
    ...a,
    deliveryPersonId: a.vendorStaffSnapshot
      ? { _id: a.deliveryPersonId, ...a.vendorStaffSnapshot }
      : a.deliveryPersonId,
  }));

  return res.status(200).json(new ApiResponse(200, hydrated, "Assignments fetched"));
});

// ── Admin: Get all assignments ────────────────────────────────────────────
export const getAllAssignments = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const assignments = await DeliveryAssignment.find(filter)
    .sort({ createdAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit))
    .populate({ path: "orderId", select: "orderNumber totalAmount orderStatus deliveryAddress" })
    .populate({ path: "deliveryPersonId", select: "name phone" })
    .lean();

  const total = await DeliveryAssignment.countDocuments(filter);
  return res.status(200).json(new ApiResponse(200, { assignments, pagination: { total, currentPage: parseInt(page), totalPages: Math.ceil(total / parseInt(limit)) } }, "Assignments fetched"));
});

// ── Delivery: Verify OTP before marking delivered ─────────────────────────
export const verifyDeliveryOtp = asyncHandler(async (req, res) => {
  const { assignmentId } = req.params;
  const { otp } = req.body;

  if (!otp || String(otp).length !== 4) {
    throw new ApiError(400, "Please enter a valid 4-digit OTP");
  }

  if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
    throw new ApiError(400, "Invalid assignment ID");
  }

  const assignment = await DeliveryAssignment.findOne({
    _id: assignmentId,
    deliveryPersonId: req.user._id,
    status: "OUT_FOR_DELIVERY",
  }).populate("orderId");

  if (!assignment) {
    throw new ApiError(404, "Assignment not found or not in OUT_FOR_DELIVERY state");
  }

  const order = assignment.orderId;

  if (!order?.deliveryOtp?.code) {
    throw new ApiError(400, "OTP not available for this order");
  }

  if (order.deliveryOtp.verified) {
    return res.status(200).json(new ApiResponse(200, { verified: true }, "OTP already verified"));
  }

  if (order.deliveryOtp.code !== String(otp).trim()) {
    throw new ApiError(400, "Incorrect OTP. Please ask the buyer for the correct code.");
  }

  order.deliveryOtp.verified = true;
  order.deliveryOtp.verifiedAt = new Date();
  await order.save();

  return res.status(200).json(new ApiResponse(200, { verified: true }, "OTP verified successfully! You can now mark the order as delivered."));
});