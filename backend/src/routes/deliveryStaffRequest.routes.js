// backend/src/routes/deliveryStaffRequest.routes.js
import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";
import {
  getVendorsByCity,
  submitDeliveryRequest,
  getMyRequestStatus,
  getVendorPendingRequests,
  respondToRequest,
  getAdminPendingDeliveryRequests,
  adminApproveDeliveryRequest,
  adminRejectDeliveryRequest,
} from "../controllers/deliveryStaffRequest.controller.js";

const router = Router();

// Public: get vendor list by city (used during registration)
router.get("/vendors-by-city", getVendorsByCity);

// Delivery person routes
// Requires Aadhaar + PAN image upload on first request submission
router.post(
  "/request",
  verifyJWT,
  authorizeRoles("EMPLOYEE"),
  upload.fields([
    { name: "aadhaar", maxCount: 1 },
    { name: "pan",     maxCount: 1 },
  ]),
  submitDeliveryRequest
);
router.get("/my-requests", verifyJWT, authorizeRoles("EMPLOYEE"), getMyRequestStatus);

// Vendor routes
router.get("/pending", verifyJWT, authorizeRoles("VENDOR"), getVendorPendingRequests);
router.patch("/:requestId/respond", verifyJWT, authorizeRoles("VENDOR"), respondToRequest);

// Admin routes
router.get("/admin/all", verifyJWT, authorizeRoles("ADMIN"), getAdminPendingDeliveryRequests);
router.patch("/admin/:requestId/approve", verifyJWT, authorizeRoles("ADMIN"), adminApproveDeliveryRequest);
router.patch("/admin/:requestId/reject", verifyJWT, authorizeRoles("ADMIN"), adminRejectDeliveryRequest);

export default router;