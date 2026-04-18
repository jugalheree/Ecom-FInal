import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import {
  placeAdvancedOrder,
  getMyAdvancedOrders,
  getAdvancedOrderDetail,
  cancelAdvancedOrder,
  getVendorAdvancedOrders,
  vendorReviewAdvancedOrder,
  updateDeliveryScheduleStatus,
} from "../controllers/order.controller.js";

const router = Router();

// ── Buyer routes ─────────────────────────────────────────────────────────────
router.post("/place", verifyJWT, authorizeRoles("BUYER"), placeAdvancedOrder);
router.get("/my-orders", verifyJWT, authorizeRoles("BUYER"), getMyAdvancedOrders);
router.get("/my-orders/:advancedOrderId", verifyJWT, authorizeRoles("BUYER"), getAdvancedOrderDetail);
router.patch("/my-orders/:advancedOrderId/cancel", verifyJWT, authorizeRoles("BUYER"), cancelAdvancedOrder);

// ── Vendor routes ─────────────────────────────────────────────────────────────
router.get("/vendor/orders", verifyJWT, authorizeRoles("VENDOR"), getVendorAdvancedOrders);
router.patch("/vendor/orders/:advancedOrderId/review", verifyJWT, authorizeRoles("VENDOR"), vendorReviewAdvancedOrder);
router.patch(
  "/vendor/orders/:advancedOrderId/schedules/:scheduleId",
  verifyJWT,
  authorizeRoles("VENDOR"),
  updateDeliveryScheduleStatus
);

export default router;
