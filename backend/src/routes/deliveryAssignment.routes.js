// backend/src/routes/deliveryAssignment.routes.js
import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import {
  getDeliveryStaff, assignDelivery, getMyAssignments,
  updateAssignmentStatus, getVendorDeliveryUpdates,
  getAllAssignments, assignDeliveryByVendor, getVendorDeliveryAssignments,
  verifyDeliveryOtp,
} from "../controllers/deliveryAssignment.controller.js";
import { DeliveryAssignment } from "../models/order/DeliveryAssignment.model.js";

const router = Router();
router.use(verifyJWT);

// Admin routes
router.get("/staff", authorizeRoles("ADMIN"), getDeliveryStaff);
router.post("/assign", authorizeRoles("ADMIN"), assignDelivery);
router.get("/all", authorizeRoles("ADMIN"), getAllAssignments);

// Delivery person routes
router.get("/my", authorizeRoles("EMPLOYEE"), getMyAssignments);
router.patch("/:assignmentId/status", authorizeRoles("EMPLOYEE"), updateAssignmentStatus);
router.post("/:assignmentId/verify-otp", authorizeRoles("EMPLOYEE"), verifyDeliveryOtp);
router.post("/location", authorizeRoles("EMPLOYEE"), async (req, res) => {
  try {
    const { lat, lng, assignmentId } = req.body;
    if (!lat || !lng) return res.status(400).json({ message: "lat and lng required" });

    // Find the active assignment for this delivery person
    let assignment;
    if (assignmentId) {
      assignment = await DeliveryAssignment.findOne({
        _id: assignmentId,
        deliveryPersonId: req.user._id,
        status: { $nin: ["DELIVERED", "FAILED", "REASSIGNED"] },
      });
    } else {
      // Fall back to most recent active assignment
      assignment = await DeliveryAssignment.findOne({
        deliveryPersonId: req.user._id,
        status: { $nin: ["DELIVERED", "FAILED", "REASSIGNED"] },
      }).sort({ updatedAt: -1 });
    }

    if (!assignment) {
      return res.status(404).json({ success: false, message: "No active assignment found" });
    }

    assignment.deliveryLocation = { lat, lng, updatedAt: new Date() };
    await assignment.save();

    return res.status(200).json({ success: true, message: "Location updated", lat, lng });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to update location" });
  }
});

// Vendor routes
router.get("/vendor-updates", authorizeRoles("VENDOR"), getVendorDeliveryUpdates);
router.get("/vendor-assignments", authorizeRoles("VENDOR"), getVendorDeliveryAssignments);
router.post("/vendor-assign", authorizeRoles("VENDOR"), assignDeliveryByVendor);

// Buyer route — get delivery boy's last known location for an order
router.get("/order-location/:orderId", authorizeRoles("BUYER", "VENDOR", "ADMIN"), async (req, res) => {
  try {
    const { orderId } = req.params;
    const assignment = await DeliveryAssignment.findOne({
      orderId,
      status: { $in: ["ACCEPTED", "PICKED_UP", "OUT_FOR_DELIVERY"] },
    })
      .sort({ updatedAt: -1 })
      .select("deliveryLocation status deliveryPersonId vendorStaffSnapshot")
      .lean();

    if (!assignment || !assignment.deliveryLocation?.lat) {
      return res.status(200).json({ success: true, data: null, message: "No location shared yet" });
    }

    return res.status(200).json({
      success: true,
      data: {
        lat: assignment.deliveryLocation.lat,
        lng: assignment.deliveryLocation.lng,
        updatedAt: assignment.deliveryLocation.updatedAt,
        deliveryPersonName: assignment.vendorStaffSnapshot?.name || "Delivery Partner",
        status: assignment.status,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to fetch location" });
  }
});

export default router;