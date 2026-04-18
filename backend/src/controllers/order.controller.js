import logger from "../utils/logger.js";
import mongoose from "mongoose";
import { Cart } from "../models/order/Cart.model.js";
import { Order } from "../models/order/Order.model.js";
import { Product } from "../models/product/Product.model.js";
import { AdvancedOrder } from "../models/order/AdvancedOrder.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Vendor } from "../models/vendor/Vendor.model.js";
import { ReturnRequest } from "../models/order/ReturnRequest.model.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { TradeWallet } from "../models/finance/TradeWallet.model.js";
import { WalletTransaction } from "../models/finance/WalletTransaction.model.js";
import { Coupon } from "../models/finance/Coupon.model.js";
import { User } from "../models/auth/User.model.js";
import {
  sendOrderConfirmationEmail,
  sendOrderDeliveredEmail,
  sendVendorNewOrderEmail,
} from "../utils/email.js";
import {
  computeBuyerScore,
  computeVendorScore,
  computeProductRatingScore,
} from "./scoreComputation.controller.js";
import { PlatformConfig } from "../models/finance/PlatformConfig.model.js";

const RETURN_WINDOW_DAYS = 7;
const PAYMENT_EXPIRY_MINUTES = 15;

export const placeOrder = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const buyerId = req.user._id;
    const {
      selectedProductIds,
      scheduledDate,
      isRecurring,
      recurringIntervalDays,
      deliveryAddress,
      couponCode,
      paymentMethod = "TRADE_WALLET",
      shippingCost: rawShippingCost = 0,
    } = req.body;

    // ── Validate shippingCost ──
    const shippingCost = Math.max(0, Number(rawShippingCost) || 0);

    // ── Payment method validation ──
    const ALLOWED_PAYMENT_METHODS = ["TRADE_WALLET", "COD"];
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      throw new ApiError(
        400,
        `Invalid payment method. Allowed: ${ALLOWED_PAYMENT_METHODS.join(", ")}`
      );
    }

    // -------------------------
    // ✅ Basic Validation
    // -------------------------
    if (!Array.isArray(selectedProductIds) || selectedProductIds.length === 0) {
      throw new ApiError(400, "No products selected");
    }

    const uniqueIds = [...new Set(selectedProductIds)];

    if (isRecurring && (!recurringIntervalDays || recurringIntervalDays <= 0)) {
      throw new ApiError(400, "Valid recurring interval required");
    }

    // FIX: Validate scheduledDate EARLY — before any DB writes or stock deductions
    if (scheduledDate) {
      const scheduled = new Date(scheduledDate);
      if (isNaN(scheduled.getTime())) {
        throw new ApiError(400, "Invalid scheduled date format");
      }
      if (scheduled <= new Date()) {
        throw new ApiError(400, "Scheduled date must be in the future");
      }
    }

    // -------------------------
    // ✅ Fetch Cart
    // -------------------------
    const cart = await Cart.findOne({ userId: buyerId }).session(session);

    if (!cart || cart.items.length === 0) {
      throw new ApiError(400, "Cart is empty");
    }

    const selectedItems = cart.items.filter((item) =>
      uniqueIds.includes(item.productId.toString())
    );

    if (selectedItems.length === 0) {
      throw new ApiError(400, "Selected items not found in cart");
    }

    // -------------------------
    // ✅ Fetch Products in Bulk
    // -------------------------
    const products = await Product.find({
      _id: { $in: selectedItems.map((i) => i.productId) },
      approvalStatus: "APPROVED",
      isActive: true,
    }).session(session);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    let totalAmount = 0;
    const orderItems = [];
    const bulkStockOps = [];

    // -------------------------
    // ✅ Validate Each Item
    // -------------------------
    for (const item of selectedItems) {
      const product = productMap.get(item.productId.toString());

      if (!product) {
        throw new ApiError(400, "Product unavailable");
      }

      // B2B validation
      if (product.saleType === "B2B" && !req.user.isB2B) {
        throw new ApiError(
          403,
          `Product ${product.title} is available for B2B buyers only`
        );
      }

      // Min quantity
      if (item.quantity < product.minOrderQty) {
        throw new ApiError(
          400,
          `Minimum quantity not met for ${product.title}`
        );
      }

      // Max quantity
      if (product.maxOrderQty && item.quantity > product.maxOrderQty) {
        throw new ApiError(
          400,
          `Maximum quantity exceeded for ${product.title}`
        );
      }

      // Price protection — validate against effective price (accounts for vendor + festival discounts)
      const _vendorDiscount = product.vendorDiscountPercent || 0;
      const _festivalDiscount = product.festivalDiscountPercent || 0;
      const _combined = Math.min(100, _vendorDiscount + _festivalDiscount);
      const _effectivePrice =
        _combined > 0
          ? Math.round(product.price * (1 - _combined / 100) * 100) / 100
          : product.price;

      if (Math.abs(item.priceAtTime - _effectivePrice) > 0.01) {
        throw new ApiError(
          400,
          `Price changed for ${product.title}. Please refresh cart.`
        );
      }

      // Prepare stock update
      bulkStockOps.push({
        updateOne: {
          filter: {
            _id: product._id,
            stock: { $gte: item.quantity },
          },
          update: { $inc: { stock: -item.quantity } },
        },
      });

      totalAmount += item.priceAtTime * item.quantity;

      orderItems.push({
        productId: product._id,
        vendorId: product.vendorId,
        quantity: item.quantity,
        priceAtPurchase: item.priceAtTime,
      });
    }

    // -------------------------
    // ✅ Execute Safe Stock Deduction
    // -------------------------
    const bulkResult = await Product.bulkWrite(bulkStockOps, { session });

    if (bulkResult.modifiedCount !== selectedItems.length) {
      throw new ApiError(
        400,
        "One or more items are out of stock. Please refresh your cart."
      );
    }

    // -------------------------
    // ✅ Apply Coupon (if provided)
    // -------------------------
    let discountAmount = 0;
    let appliedCoupon = null;

    if (couponCode) {
      appliedCoupon = await Coupon.findOne({
        code: couponCode.toUpperCase().trim(),
        isActive: true,
      }).session(session);

      if (!appliedCoupon)
        throw new ApiError(400, "Invalid or inactive coupon code");
      if (appliedCoupon.expiresAt && new Date() > appliedCoupon.expiresAt)
        throw new ApiError(400, "Coupon has expired");
      if (
        appliedCoupon.usageLimit !== null &&
        appliedCoupon.usedCount >= appliedCoupon.usageLimit
      ) {
        throw new ApiError(400, "Coupon usage limit reached");
      }
      if (totalAmount < appliedCoupon.minOrderValue) {
        throw new ApiError(
          400,
          `Minimum order of ₹${appliedCoupon.minOrderValue} required for this coupon`
        );
      }

      if (appliedCoupon.discountType === "PERCENT") {
        discountAmount = Math.round(
          (totalAmount * appliedCoupon.discountValue) / 100
        );
        if (appliedCoupon.maxDiscount)
          discountAmount = Math.min(discountAmount, appliedCoupon.maxDiscount);
      } else {
        discountAmount = Math.min(appliedCoupon.discountValue, totalAmount);
      }
    }

    const finalAmount = Math.max(
      0,
      totalAmount + shippingCost - discountAmount
    );

    // -------------------------
    // ✅ Wallet Payment (if selected)
    // -------------------------
    let wallet = null;
    if (paymentMethod === "TRADE_WALLET") {
      wallet = await TradeWallet.findOne({ userId: buyerId }).session(session);
      if (!wallet)
        throw new ApiError(400, "Wallet not found. Please add funds first.");
      const available = wallet.balance - wallet.locked;
      if (available < finalAmount) {
        throw new ApiError(
          400,
          `Insufficient wallet balance. Available: ₹${available.toFixed(2)}, Required: ₹${finalAmount.toFixed(2)}`
        );
      }
      wallet.balance -= finalAmount;
      await wallet.save({ session });
    }

    // -------------------------
    // ✅ Create Order
    // -------------------------
    const returnWindowEndsAt = new Date();
    returnWindowEndsAt.setDate(
      returnWindowEndsAt.getDate() + RETURN_WINDOW_DAYS
    );

    // Estimate delivery: find max delivery days across items
    const maxDeliveryDays = Math.max(
      ...orderItems.map((oi) => {
        const p = productMap.get(oi.productId.toString());
        return p?.maxDeliveryDays || 5;
      })
    );
    const estimatedDeliveryDate = new Date();
    estimatedDeliveryDate.setDate(
      estimatedDeliveryDate.getDate() + maxDeliveryDays
    );

    const isWalletPaid = paymentMethod === "TRADE_WALLET";

    const [order] = await Order.create(
      [
        {
          buyerId,
          items: orderItems,
          totalAmount: finalAmount,
          shippingCost,
          discountAmount,
          couponCode: appliedCoupon?.code,
          deliveryAddress: deliveryAddress || {},
          estimatedDeliveryDate,
          // 🔐 Generate 4-digit delivery OTP at order creation
          deliveryOtp: {
            code: String(Math.floor(1000 + Math.random() * 9000)),
            verified: false,
            verifiedAt: null,
          },
          deliveryTracking: [
            {
              status: "ORDER_PLACED",
              message: "Your order has been placed successfully",
              timestamp: new Date(),
            },
            ...(isWalletPaid
              ? [
                  {
                    status: "PAYMENT_CONFIRMED",
                    message: "Payment received via Trade Wallet",
                    timestamp: new Date(),
                  },
                ]
              : []),
          ],
          paymentMethod,
          orderStatus: isWalletPaid ? "CONFIRMED" : "PENDING_PAYMENT",
          paymentStatus: isWalletPaid ? "PAID" : "PENDING",
          paymentExpiresAt: isWalletPaid
            ? undefined
            : new Date(Date.now() + PAYMENT_EXPIRY_MINUTES * 60 * 1000),
          returnWindowEndsAt,
        },
      ],
      { session }
    );

    // Record wallet debit transaction
    if (isWalletPaid) {
      await WalletTransaction.create(
        [
          {
            userId: buyerId,
            type: "DEBIT",
            amount: finalAmount,
            description: `Payment for order #${order._id}`,
            status: "COMPLETED",
            orderId: order._id,
          },
        ],
        { session }
      );
    }

    // Increment coupon usage count atomically
    if (appliedCoupon) {
      await Coupon.findByIdAndUpdate(
        appliedCoupon._id,
        { $inc: { usedCount: 1 } },
        { session }
      );
    }

    // -------------------------
    // ✅ Handle Scheduled / Recurring
    // -------------------------
    if (scheduledDate) {
      const scheduled = new Date(scheduledDate);
      // (Validation already done at the top of this function)

      await AdvancedOrder.create(
        [
          {
            orderId: order._id,
            userId: buyerId,
            scheduledDate: scheduled,
            isRecurring: !!isRecurring,
            recurringIntervalDays: isRecurring
              ? recurringIntervalDays
              : undefined,
            nextExecutionDate: isRecurring ? scheduled : undefined,
          },
        ],
        { session }
      );
    }

    // -------------------------
    // ✅ Remove Selected Items from Cart
    // -------------------------
    await Cart.updateOne(
      { userId: buyerId },
      {
        $pull: {
          items: {
            productId: { $in: uniqueIds },
          },
        },
      },
      { session }
    );

    // -------------------------
    // ✅ Commit Transaction
    // -------------------------
    await session.commitTransaction();
    session.endSession();

    // Send order confirmation email (non-blocking)
    try {
      const buyer = await User.findById(buyerId).select("email name").lean();
      if (buyer?.email) {
        const itemsForEmail = orderItems.map((oi) => {
          const p = productMap.get(oi.productId.toString());
          return {
            title: p?.title,
            quantity: oi.quantity,
            priceAtPurchase: oi.priceAtPurchase,
          };
        });
        sendOrderConfirmationEmail(buyer.email, buyer.name, {
          ...order.toObject(),
          items: itemsForEmail,
        }).catch((e) => logger.error("[Email] Order confirmation failed", e));
      }
    } catch {}

    // Send vendor notification emails (non-blocking) — group items by vendor
    try {
      const vendorItemMap = new Map();
      for (const oi of orderItems) {
        const vid = oi.vendorId.toString();
        if (!vendorItemMap.has(vid)) vendorItemMap.set(vid, []);
        const p = productMap.get(oi.productId.toString());
        vendorItemMap
          .get(vid)
          .push({
            title: p?.title,
            quantity: oi.quantity,
            priceAtPurchase: oi.priceAtPurchase,
          });
      }
      for (const [vendorId, items] of vendorItemMap.entries()) {
        const vendorDoc = await Vendor.findById(vendorId)
          .select("userId shopName")
          .lean();
        if (!vendorDoc?.userId) continue;
        const vendorUser = await User.findById(vendorDoc.userId)
          .select("email name")
          .lean();
        if (!vendorUser?.email) continue;
        sendVendorNewOrderEmail(
          vendorUser.email,
          vendorDoc.shopName || vendorUser.name,
          { order: order.toObject(), items }
        ).catch((e) =>
          logger.error("[Email] Vendor new order notification failed", e)
        );
      }
    } catch {}

    const successMsg = isWalletPaid
      ? "Order placed and payment confirmed!"
      : "Order placed successfully. Complete payment to confirm.";

    return res.status(201).json(new ApiResponse(201, order, successMsg));
  } catch (error) {
    // -------------------------
    // ❌ Rollback on Error
    // -------------------------
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});

// POST /api/orders/place/:orderId/pay — pay a pending order via Trade Wallet
export const walletPayOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const order = await Order.findOne({
      _id: orderId,
      buyerId: userId,
    }).session(session);
    if (!order) throw new ApiError(404, "Order not found");
    if (order.paymentStatus === "PAID")
      throw new ApiError(400, "Order already paid");
    if (order.paymentExpiresAt && order.paymentExpiresAt < new Date()) {
      throw new ApiError(
        400,
        "Payment window has expired. Please place a new order."
      );
    }

    const wallet = await TradeWallet.findOne({ userId }).session(session);
    if (!wallet)
      throw new ApiError(400, "Wallet not found. Please add funds first.");

    const available = wallet.balance - wallet.locked;
    if (available < order.totalAmount) {
      throw new ApiError(
        400,
        `Insufficient wallet balance. Available: ₹${available.toFixed(2)}, Required: ₹${order.totalAmount.toFixed(2)}`
      );
    }

    wallet.balance -= order.totalAmount;
    await wallet.save({ session });

    await WalletTransaction.create(
      [
        {
          userId,
          type: "DEBIT",
          amount: order.totalAmount,
          description: `Payment for order #${order._id}`,
          status: "COMPLETED",
          orderId: order._id,
        },
      ],
      { session }
    );

    order.paymentStatus = "PAID";
    order.paymentMethod = "TRADE_WALLET";
    order.orderStatus = "CONFIRMED";
    order.deliveryTracking.push({
      status: "PAYMENT_CONFIRMED",
      message: "Payment received via Trade Wallet",
      timestamp: new Date(),
    });
    await order.save({ session });

    await session.commitTransaction();
    session.endSession();

    return res
      .status(200)
      .json(
        new ApiResponse(200, order, "Payment successful. Order confirmed!")
      );
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});

// get all orders for a user
export const getMyOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  let { page = 1, limit = 10, status } = req.query;

  page = Math.max(parseInt(page), 1);
  limit = Math.min(Math.max(parseInt(limit), 1), 50);

  const filter = { buyerId: userId };

  if (status) {
    filter.orderStatus = status;
  }

  const skip = (page - 1) * limit;

  const [orders, totalOrders] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: "items.productId",
        select: "title price",
      })
      .lean(),

    Order.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        orders,
        pagination: {
          total: totalOrders,
          page,
          limit,
          totalPages: Math.ceil(totalOrders / limit),
        },
      },
      "Orders fetched successfully"
    )
  );
});

//get order details
export const getOrderDetails = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order id");
  }

  const [order, advancedOrder] = await Promise.all([
    Order.findById(orderId)
      .populate({
        path: "items.productId",
        select: "title price",
      })
      .populate({
        path: "items.vendorId",
        select: "shopName",
      })
      .lean(),

    AdvancedOrder.findOne({ orderId }).lean(),
  ]);

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (order.buyerId.toString() !== userId.toString()) {
    throw new ApiError(403, "Unauthorized access");
  }

  const ProductImage = mongoose.model("ProductImage");

  const productIds = order.items.map((i) => i.productId._id);

  const images = await ProductImage.find({
    productId: { $in: productIds },
    isActive: true,
  })
    .sort({ order: 1 })
    .select("imageUrl isPrimary productId")
    .lean();

  const imageMap = {};

  images.forEach((img) => {
    const key = img.productId.toString();
    if (!imageMap[key]) imageMap[key] = [];
    imageMap[key].push(img);
  });

  order.items.forEach((item) => {
    item.productImages = imageMap[item.productId._id.toString()] || [];
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        order: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus,
          paymentMethod: order.paymentMethod,
          totalAmount: order.totalAmount,
          returnWindowEndsAt: order.returnWindowEndsAt,
          deliveryAddress: order.deliveryAddress,
          estimatedDeliveryDate: order.estimatedDeliveryDate,
          createdAt: order.createdAt,
          items: order.items,
          // 🔐 OTP — only buyer can see this (auth check above ensures that)
          deliveryOtp: order.deliveryOtp
            ? {
                code: order.deliveryOtp.code,
                verified: order.deliveryOtp.verified,
                verifiedAt: order.deliveryOtp.verifiedAt,
              }
            : null,
        },
        advancedOrder,
      },
      "Order details fetched successfully"
    )
  );
});

// get orders for vendor's products
export const getVendorOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  let { page = 1, limit = 10, status } = req.query;

  page = Math.max(parseInt(page), 1);
  limit = Math.min(Math.max(parseInt(limit), 1), 50);

  const vendor = await Vendor.findOne({ userId }).lean();

  if (!vendor) {
    throw new ApiError(404, "Vendor profile not found");
  }

  const matchStage = {
    "items.vendorId": vendor._id,
  };

  if (status) {
    matchStage.orderStatus = status;
  }

  const pipeline = [
    { $match: matchStage },

    { $sort: { createdAt: -1 } },

    {
      $addFields: {
        items: {
          $filter: {
            input: "$items",
            as: "item",
            cond: { $eq: ["$$item.vendorId", vendor._id] },
          },
        },
      },
    },

    {
      $lookup: {
        from: "products",
        localField: "items.productId",
        foreignField: "_id",
        as: "productDetails",
      },
    },

    // Lookup buyer name
    {
      $lookup: {
        from: "users",
        localField: "buyerId",
        foreignField: "_id",
        as: "buyerInfo",
      },
    },
    { $unwind: { path: "$buyerInfo", preserveNullAndEmptyArrays: true } },

    {
      $project: {
        orderNumber: 1,
        orderStatus: 1,
        paymentStatus: 1,
        createdAt: 1,
        totalAmount: 1,
        deliveryAddress: 1,
        items: 1,
        productDetails: 1,
        buyerName: "$buyerInfo.name",
        buyerPhone: "$buyerInfo.phone",
        isDealOrder: 1,
        dealId: 1,
      },
    },

    { $skip: (page - 1) * limit },

    { $limit: limit },
  ];

  const [orders, totalCount] = await Promise.all([
    Order.aggregate(pipeline),
    Order.aggregate([{ $match: matchStage }, { $count: "total" }]),
  ]);

  const total = totalCount[0]?.total || 0;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        orders,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Vendor orders fetched successfully"
    )
  );
});

export const shipOrderItem = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { productId, action } = req.body; // action: PACK | PICKUP | SHIP | OUT_FOR_DELIVERY | DELIVER
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const vendor = await Vendor.findOne({ userId }).lean();

  if (!vendor) {
    throw new ApiError(404, "Vendor profile not found");
  }

  const order = await Order.findOne({
    _id: orderId,
    "items.productId": productId,
    "items.vendorId": vendor._id,
  });

  if (!order) {
    throw new ApiError(403, "You cannot update this product");
  }

  if (order.orderStatus === "CANCELLED") {
    throw new ApiError(400, "Order is cancelled");
  }

  const item = order.items.find(
    (i) =>
      i.productId.toString() === productId &&
      i.vendorId.toString() === vendor._id.toString()
  );

  const trackingStep = action || "SHIP";

  // Status machine
  const statusMap = {
    PACK: {
      itemStatus: "PACKED",
      orderStatus: "PROCESSING",
      trackStatus: "PACKED",
      msg: "Your order has been packed and is ready for pickup",
    },
    PICKUP: {
      itemStatus: "PICKED_UP",
      orderStatus: "PICKED_UP",
      trackStatus: "PICKED_UP",
      msg: "Order picked up by delivery partner",
    },
    SHIP: {
      itemStatus: "SHIPPED",
      orderStatus: "SHIPPED",
      trackStatus: "IN_TRANSIT",
      msg: "Your order is on its way!",
    },
    OUT_FOR_DELIVERY: {
      itemStatus: "OUT_FOR_DELIVERY",
      orderStatus: "OUT_FOR_DELIVERY",
      trackStatus: "OUT_FOR_DELIVERY",
      msg: "Out for delivery — your order will arrive today!",
    },
    DELIVER: {
      itemStatus: "DELIVERED",
      orderStatus: "DELIVERED",
      trackStatus: "DELIVERED",
      msg: "Order delivered successfully. Enjoy your purchase!",
    },
  };

  const step = statusMap[trackingStep] || statusMap.SHIP;

  item.status = step.itemStatus;
  if (step.itemStatus === "SHIPPED") item.shippedAt = new Date();
  if (step.itemStatus === "PACKED") item.packedAt = new Date();
  if (step.itemStatus === "PICKED_UP") item.pickedUpAt = new Date();
  if (step.itemStatus === "OUT_FOR_DELIVERY")
    item.outForDeliveryAt = new Date();
  if (step.itemStatus === "DELIVERED") item.deliveredAt = new Date();

  // Check if all items have the same or later status
  const allAtStatus = order.items.every(
    (i) => i.status === step.itemStatus || i.status === "DELIVERED"
  );
  if (allAtStatus) {
    order.orderStatus = step.orderStatus;
  }

  // Add tracking entry
  order.deliveryTracking.push({
    status: step.trackStatus,
    message: step.msg,
    timestamp: new Date(),
  });

  // If delivered, also add tracking + update vendor stats
  if (step.itemStatus === "DELIVERED") {
    // Update vendor delivery speed score (simplified)
    const diffMs = new Date() - order.createdAt;
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    const expectedDays = 5; // default
    const speedScore =
      diffDays <= expectedDays
        ? 10
        : Math.max(1, 10 - (diffDays - expectedDays));
    await Vendor.findByIdAndUpdate(vendor._id, {
      $inc: { totalOrders: 1 },
      $set: { deliverySpeedScore: speedScore },
    });
  }

  await order.save();

  return res
    .status(200)
    .json(new ApiResponse(200, order, "Item marked as shipped"));
});

// buyer confirms delivery of an item
export const confirmDelivery = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { productId } = req.body;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const order = await Order.findOne({
    _id: orderId,
    buyerId: userId,
    "items.productId": productId,
  });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (["CANCELLED", "REFUNDED", "RETURNED"].includes(order.orderStatus)) {
    throw new ApiError(400, "Order cannot be delivered");
  }

  const item = order.items.find((i) => i.productId.toString() === productId);

  if (!item) {
    throw new ApiError(404, "Item not found in order");
  }

  if (item.status === "DELIVERED") {
    throw new ApiError(400, "Item already delivered");
  }

  if (item.status !== "SHIPPED" && item.status !== "OUT_FOR_DELIVERY") {
    throw new ApiError(400, "Item is not shipped yet");
  }

  item.status = "DELIVERED";
  item.deliveredAt = new Date();

  const allDelivered = order.items.every((i) => i.status === "DELIVERED");

  if (allDelivered) {
    order.orderStatus = "DELIVERED";
  }

  await order.save();

  // ── Credit vendor wallet when all items are delivered ──
  if (allDelivered) {
    try {
      // Get platform commission rate (default 5%)
      const platformConfig = await PlatformConfig.findOne().lean();
      const commissionRate = platformConfig?.commissionRate ?? 5;

      // Group items by vendorId to handle multi-vendor orders
      const vendorTotals = {};
      for (const item of order.items) {
        const vid = item.vendorId?.toString();
        if (!vid) continue;
        const itemRevenue = (item.priceAtPurchase || 0) * (item.quantity || 1);
        vendorTotals[vid] = (vendorTotals[vid] || 0) + itemRevenue;
      }

      // Credit each vendor's wallet
      for (const [vendorId, grossAmount] of Object.entries(vendorTotals)) {
        const vendorDoc = await Vendor.findById(vendorId)
          .select("userId")
          .lean();
        if (!vendorDoc?.userId) continue;

        const commission = Math.round(grossAmount * commissionRate) / 100;
        const netAmount = Math.round((grossAmount - commission) * 100) / 100;

        let vendorWallet = await TradeWallet.findOne({
          userId: vendorDoc.userId,
        });
        if (!vendorWallet)
          vendorWallet = await TradeWallet.create({ userId: vendorDoc.userId });

        vendorWallet.balance =
          Math.round((vendorWallet.balance + netAmount) * 100) / 100;
        await vendorWallet.save();

        await WalletTransaction.create({
          userId: vendorDoc.userId,
          type: "CREDIT",
          amount: netAmount,
          description: `Order #${order.orderNumber || order._id.toString().slice(-8)} delivered — ₹${commission.toFixed(2)} platform commission deducted`,
          status: "COMPLETED",
          orderId: order._id,
        });
      }
    } catch (e) {
      logger.error("[Wallet] Vendor wallet credit on delivery failed", e);
    }
  }

  // Send delivery confirmation email (non-blocking)
  if (allDelivered) {
    try {
      const buyer = await User.findById(order.buyerId)
        .select("email name")
        .lean();
      if (buyer?.email) {
        sendOrderDeliveredEmail(
          buyer.email,
          buyer.name,
          order.toObject()
        ).catch((e) =>
          logger.error("[Email] Order delivered notification failed", e)
        );
      }
    } catch (e) {
      logger.error("[Email] Failed to fetch buyer for delivery email", e);
    }
  }

  return res
    .status(200)
    .json(new ApiResponse(200, order, "Delivery confirmed successfully"));
});

// cancel order by buyer
export const cancelOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  // FIX: Wrap in a session/transaction so stock restore and order update are atomic
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const order = await Order.findOne({
      _id: orderId,
      buyerId: userId,
    }).session(session);

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    if (["CANCELLED", "DELIVERED", "COMPLETED"].includes(order.orderStatus)) {
      throw new ApiError(400, "Order cannot be cancelled");
    }

    const shippedItem = order.items.some(
      (item) =>
        item.status === "SHIPPED" ||
        item.status === "OUT_FOR_DELIVERY" ||
        item.status === "DELIVERED"
    );

    if (shippedItem) {
      throw new ApiError(
        400,
        "Order cannot be cancelled because items are already shipped"
      );
    }

    // Restore stock atomically within the transaction
    const bulkStockOps = order.items.map((item) => ({
      updateOne: {
        filter: { _id: item.productId },
        update: { $inc: { stock: item.quantity } },
      },
    }));

    await Product.bulkWrite(bulkStockOps, { session });

    // Refund wallet if payment was via Trade Wallet
    if (
      order.paymentMethod === "TRADE_WALLET" &&
      order.paymentStatus === "PAID"
    ) {
      const wallet = await TradeWallet.findOne({ userId }).session(session);
      if (wallet) {
        wallet.balance =
          Math.round((wallet.balance + order.totalAmount) * 100) / 100;
        await wallet.save({ session });
        await WalletTransaction.create(
          [
            {
              userId,
              type: "CREDIT",
              amount: order.totalAmount,
              description: `Refund for cancelled order #${order._id}`,
              status: "COMPLETED",
              orderId: order._id,
            },
          ],
          { session }
        );
      }
    }

    // Cancel all items
    order.items.forEach((item) => {
      item.status = "CANCELLED";
    });

    order.orderStatus = "CANCELLED";
    order.cancelledAt = new Date();

    await order.save({ session });

    await session.commitTransaction();
    session.endSession();

    return res
      .status(200)
      .json(new ApiResponse(200, order, "Order cancelled successfully"));
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});

// return request by buyer for product

export const requestReturn = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { productId, reason, description, images } = req.body;
  const buyerId = req.user._id;
  const quantity = Number(req.body.quantity);

  const uploadedImages = [];

  if (req.files && req.files.length > 0) {
    for (const file of req.files) {
      const result = await uploadOnCloudinary(file.path);

      if (result) {
        uploadedImages.push(result.secure_url);
      }
    }
  }

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  if (!reason) {
    throw new ApiError(400, "Return reason is required");
  }

  const order = await Order.findOne({
    _id: orderId,
    buyerId,
  });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (order.orderStatus !== "DELIVERED") {
    throw new ApiError(400, "Return allowed only after delivery");
  }

  if (order.returnWindowEndsAt < new Date()) {
    throw new ApiError(400, "Return window expired");
  }

  const item = order.items.find((i) => i.productId.toString() === productId);

  if (!item) {
    throw new ApiError(404, "Product not found in order");
  }

  if (!quantity || quantity <= 0 || quantity > item.quantity) {
    throw new ApiError(400, "Invalid return quantity");
  }

  const previousReturns = await ReturnRequest.aggregate([
    {
      $match: {
        orderId: order._id,
        productId: new mongoose.Types.ObjectId(productId),
        buyerId,
      },
    },
    {
      $group: {
        _id: null,
        totalReturned: { $sum: "$quantity" },
      },
    },
  ]);

  const alreadyReturned =
    previousReturns.length > 0 ? previousReturns[0].totalReturned : 0;

  if (alreadyReturned + quantity > item.quantity) {
    throw new ApiError(400, "Return quantity exceeds purchased quantity");
  }

  if (["RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(item.status)) {
    throw new ApiError(400, "Return already requested for this item");
  }

  const existingReturn = await ReturnRequest.findOne({
    orderId,
    productId,
    buyerId,
    status: { $nin: ["REJECTED"] },
  });

  if (existingReturn) {
    throw new ApiError(400, "Return already requested for this item");
  }

  const returnRequest = await ReturnRequest.create({
    orderId,
    productId,
    vendorId: item.vendorId,
    buyerId,
    quantity,
    reason,
    description,
    images: uploadedImages,
  });

  item.status = "RETURN_REQUESTED";

  await order.save();

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        returnRequest,
        "Return request submitted successfully"
      )
    );
});

// review of return request by vendor - approve or reject return request
export const reviewReturnRequest = asyncHandler(async (req, res) => {
  const { returnId } = req.params;
  const { action, remark } = req.body;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(returnId)) {
    throw new ApiError(400, "Invalid return request id");
  }

  if (!["APPROVE", "REJECT"].includes(action)) {
    throw new ApiError(400, "Invalid action");
  }

  if (action === "REJECT" && !remark) {
    throw new ApiError(400, "Rejection remark is required");
  }

  const vendor = await Vendor.findOne({ userId });

  if (!vendor) {
    throw new ApiError(404, "Vendor profile not found");
  }

  const returnRequest = await ReturnRequest.findOne({
    _id: returnId,
    vendorId: vendor._id,
  });

  if (!returnRequest) {
    throw new ApiError(404, "Return request not found");
  }

  if (returnRequest.status !== "REQUESTED") {
    throw new ApiError(400, "Return already processed");
  }

  if (action === "APPROVE") {
    returnRequest.status = "APPROVED";
    returnRequest.approvedAt = new Date();
  } else {
    returnRequest.status = "REJECTED";
    returnRequest.rejectedAt = new Date();

    // Reset the order item status back to DELIVERED so buyer can re-request if within window
    const order = await Order.findById(returnRequest.orderId);
    if (order) {
      const item = order.items.find(
        (i) => i.productId.toString() === returnRequest.productId.toString()
      );
      if (item && item.status === "RETURN_REQUESTED") {
        item.status = "DELIVERED";
        await order.save();
      }
    }
  }

  returnRequest.vendorRemark = remark;

  await returnRequest.save();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        returnRequest,
        "Return request processed successfully"
      )
    );
});

// product pickup from buyer for return - vendor initiates pickup after approving return request
export const markReturnPickedUp = asyncHandler(async (req, res) => {
  const { returnId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(returnId)) {
    throw new ApiError(400, "Invalid return id");
  }

  // FIX: Verify the requesting user is the vendor who owns this return request
  const vendor = await Vendor.findOne({ userId });
  if (!vendor) {
    throw new ApiError(404, "Vendor profile not found");
  }

  const returnRequest = await ReturnRequest.findOne({
    _id: returnId,
    vendorId: vendor._id, // FIX: scoped to this vendor — was fetching by ID alone
  });

  if (!returnRequest) {
    throw new ApiError(404, "Return request not found");
  }

  if (returnRequest.status === "PICKED_UP") {
    throw new ApiError(400, "Return already picked up");
  }

  if (returnRequest.status !== "APPROVED") {
    throw new ApiError(400, "Return must be approved first");
  }

  returnRequest.status = "PICKED_UP";
  returnRequest.pickedUpAt = new Date();

  await returnRequest.save();

  return res
    .status(200)
    .json(
      new ApiResponse(200, returnRequest, "Return item picked up successfully")
    );
});

// return product received by vendor
export const markReturnReceived = asyncHandler(async (req, res) => {
  const { returnId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(returnId)) {
    throw new ApiError(400, "Invalid return id");
  }

  const vendor = await Vendor.findOne({ userId });

  if (!vendor) {
    throw new ApiError(404, "Vendor profile not found");
  }

  const returnRequest = await ReturnRequest.findOne({
    _id: returnId,
    vendorId: vendor._id,
  });

  if (!returnRequest) {
    throw new ApiError(404, "Return request not found");
  }

  if (returnRequest.status === "RECEIVED") {
    throw new ApiError(400, "Return already received");
  }

  if (returnRequest.status !== "PICKED_UP") {
    throw new ApiError(400, "Return must be picked up first");
  }

  returnRequest.status = "RECEIVED";
  returnRequest.receivedAt = new Date();

  await returnRequest.save();

  // ── Restore stock for returned items ──────────────────────────────────
  // Stock was deducted when the order was placed. On return receipt, restore it.
  try {
    await Product.findByIdAndUpdate(returnRequest.productId, {
      $inc: { stock: returnRequest.quantity },
    });
  } catch (e) {
    logger.error("[Return] Stock restore on return received failed", e);
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, returnRequest, "Returned item received by vendor")
    );
});

// refund request
export const refundReturnRequest = asyncHandler(async (req, res) => {
  const { returnId } = req.params;
  const { refundAmount, refundMethod, adminRemark } = req.body;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(returnId)) {
    throw new ApiError(400, "Invalid return id");
  }

  const returnRequest = await ReturnRequest.findById(returnId);

  if (!returnRequest) {
    throw new ApiError(404, "Return request not found");
  }

  // If caller is a VENDOR, ensure they own this return
  if (req.user.role === "VENDOR") {
    const vendor = await Vendor.findOne({ userId });
    if (
      !vendor ||
      returnRequest.vendorId.toString() !== vendor._id.toString()
    ) {
      throw new ApiError(403, "Not authorised to process this refund");
    }
  }

  if (returnRequest.status === "REFUNDED") {
    throw new ApiError(400, "Refund already processed");
  }

  if (returnRequest.status !== "RECEIVED") {
    throw new ApiError(400, "Item must be received before refund");
  }

  // update return request
  returnRequest.status = "REFUNDED";
  returnRequest.refundedAt = new Date();
  returnRequest.refundMethod = refundMethod;
  returnRequest.adminRemark = adminRemark;

  // ── Buyer score refund deduction ────────────────────────────────────────
  // If buyer score < 60, they receive 5% less refund
  const buyer = await User.findById(returnRequest.buyerId)
    .select("buyerScore")
    .lean();
  const buyerScore = buyer?.buyerScore ?? 100;
  const baseRefund = Number(refundAmount) || 0;
  const adjustedRefund =
    buyerScore < 60
      ? Math.round(baseRefund * 0.95 * 100) / 100 // 5% deduction
      : baseRefund;

  returnRequest.refundAmount = adjustedRefund;

  await returnRequest.save();

  // Wallet refund
  let buyerWallet = await TradeWallet.findOne({
    userId: returnRequest.buyerId,
  });
  if (!buyerWallet)
    buyerWallet = await TradeWallet.create({ userId: returnRequest.buyerId });
  buyerWallet.balance =
    Math.round((buyerWallet.balance + adjustedRefund) * 100) / 100;
  await buyerWallet.save();

  await WalletTransaction.create({
    userId: returnRequest.buyerId,
    type: "REFUND",
    amount: adjustedRefund,
    description: `Refund for return #${returnRequest._id}${buyerScore < 60 ? " (5% deduction applied — low trust score)" : ""}`,
    status: "COMPLETED",
    orderId: returnRequest.orderId,
  });

  // update order item
  const order = await Order.findById(returnRequest.orderId);
  if (order) {
    const item = order.items.find(
      (i) => i.productId.toString() === returnRequest.productId.toString()
    );
    if (item) item.status = "REFUNDED";

    const allRefunded = order.items.every((i) => i.status === "REFUNDED");
    if (allRefunded) {
      order.orderStatus = "REFUNDED";
      order.paymentStatus = "REFUNDED";
    }
    await order.save();
  }

  // Recompute buyer + vendor + product scores asynchronously
  computeBuyerScore(returnRequest.buyerId).catch((e) =>
    logger.error("[Score] buyerScore recompute failed", e)
  );
  computeVendorScore(returnRequest.vendorId).catch((e) =>
    logger.error("[Score] vendorScore recompute failed", e)
  );
  computeProductRatingScore(returnRequest.productId).catch((e) =>
    logger.error("[Score] productRating recompute failed", e)
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { ...returnRequest.toObject(), adjustedRefund },
        "Refund processed successfully"
      )
    );
});

// order status
export const getOrderTimeline = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order id");
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (order.buyerId.toString() !== userId.toString()) {
    throw new ApiError(403, "Unauthorized");
  }

  const timeline = [];

  // ── Delivery tracking events from order.deliveryTracking array ──
  // This array is populated at order creation and updated by vendor/delivery actions.
  // Map each stored event into the timeline using 'timestamp' field (matches frontend).
  if (order.deliveryTracking && order.deliveryTracking.length > 0) {
    for (const event of order.deliveryTracking) {
      timeline.push({
        status: event.status,
        message: event.message || "",
        timestamp: event.timestamp || event.time || event.createdAt,
      });
    }
  } else {
    // Fallback: reconstruct from order fields if deliveryTracking is empty
    timeline.push({
      status: "ORDER_PLACED",
      message: "Order placed successfully",
      timestamp: order.createdAt,
    });

    if (order.paymentStatus === "PAID") {
      timeline.push({
        status: "PAYMENT_CONFIRMED",
        message: "Payment confirmed",
        timestamp: order.updatedAt,
      });
    }
  }

  // ── Ensure ORDER_PLACED is always present ──
  const hasOrderPlaced = timeline.some((t) => t.status === "ORDER_PLACED");
  if (!hasOrderPlaced) {
    timeline.unshift({
      status: "ORDER_PLACED",
      message: "Order placed successfully",
      timestamp: order.createdAt,
    });
  }

  // ── Infer PAYMENT_CONFIRMED from paymentStatus if not already in tracking ──
  const hasPayment = timeline.some((t) => t.status === "PAYMENT_CONFIRMED");
  if (!hasPayment && order.paymentStatus === "PAID") {
    timeline.push({
      status: "PAYMENT_CONFIRMED",
      message: "Payment confirmed",
      timestamp: order.updatedAt,
    });
  }

  // ── Infer DELIVERED from item-level deliveredAt if not in tracking ──
  const hasDelivered = timeline.some((t) => t.status === "DELIVERED");
  if (!hasDelivered) {
    const deliveredItems = order.items.filter((i) => i.deliveredAt);
    if (deliveredItems.length > 0) {
      timeline.push({
        status: "DELIVERED",
        message: "Order delivered successfully",
        timestamp: deliveredItems[0].deliveredAt,
      });
    }
  }

  // ── Return timeline (using 'timestamp' field for consistency) ──
  const returnRequests = await ReturnRequest.find({ orderId });

  for (const r of returnRequests) {
    timeline.push({
      status: "RETURN_REQUESTED",
      message: "Return requested",
      timestamp: r.requestedAt,
    });

    if (r.approvedAt) {
      timeline.push({
        status: "RETURN_APPROVED",
        message: "Vendor approved return",
        timestamp: r.approvedAt,
      });
    }

    if (r.pickedUpAt) {
      timeline.push({
        status: "RETURN_PICKED_UP",
        message: "Item picked up",
        timestamp: r.pickedUpAt,
      });
    }

    if (r.receivedAt) {
      timeline.push({
        status: "RETURN_RECEIVED",
        message: "Vendor received returned item",
        timestamp: r.receivedAt,
      });
    }

    if (r.refundedAt) {
      timeline.push({
        status: "REFUND_COMPLETED",
        message: "Refund completed",
        timestamp: r.refundedAt,
      });
    }
  }

  // Sort chronologically
  timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  return res
    .status(200)
    .json(
      new ApiResponse(200, timeline, "Order timeline fetched successfully")
    );
});

// ── Get vendor return requests ─────────────────────────────────────────────
export const getVendorReturns = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ userId: req.user._id }).lean();
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  const { status } = req.query;
  const filter = { vendorId: vendor._id };
  if (status) filter.status = status;

  const returns = await ReturnRequest.find(filter)
    .populate("orderId", "orderNumber totalAmount")
    .populate("productId", "title primaryImage price")
    .populate("buyerId", "name email phone")
    .sort({ createdAt: -1 })
    .lean();

  return res
    .status(200)
    .json(new ApiResponse(200, returns, "Return requests fetched"));
});

// GET /api/admin/returns  — fetch ALL return requests across all vendors
export const getAdminReturns = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;

  const filter = {};
  if (status) filter.status = status;

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [returns, total] = await Promise.all([
    ReturnRequest.find(filter)
      .populate("orderId", "orderNumber totalAmount")
      .populate("productId", "title price")
      .populate("buyerId", "name email phone")
      .populate("vendorId", "shopName")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean(),
    ReturnRequest.countDocuments(filter),
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { returns, total, page: parseInt(page), limit: parseInt(limit) },
        "All return requests fetched"
      )
    );
});

// ══════════════════════════════════════════════════════════════════════════
// ADVANCED ORDER FEATURE
// ══════════════════════════════════════════════════════════════════════════

// ── Place Advanced Order ─────────────────────────────────────────────────
// Supports:
//   1. SCHEDULED  — buyer sets a future date (must be >= vendor min delivery days)
//   2. INTERVAL   — buyer sets interval (days) + how many times (maxOccurrences)
export const placeAdvancedOrder = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const buyerId = req.user._id;
    const {
      selectedProductIds,
      deliveryAddress,
      couponCode,
      paymentMethod = "TRADE_WALLET",

      // Advanced order fields
      advancedOrderType, // "SCHEDULED" | "INTERVAL"
      scheduledDate, // for SCHEDULED
      recurringIntervalDays, // for INTERVAL
      maxOccurrences, // for INTERVAL (how many times to deliver)
    } = req.body;

    // ── Validate advancedOrderType ────────────────────────────────────────
    if (!["SCHEDULED", "INTERVAL"].includes(advancedOrderType)) {
      throw new ApiError(
        400,
        "advancedOrderType must be 'SCHEDULED' or 'INTERVAL'"
      );
    }

    // ── Validate payment method ───────────────────────────────────────────
    const ALLOWED_PAYMENT_METHODS = ["TRADE_WALLET", "COD"];
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      throw new ApiError(
        400,
        `Invalid payment method. Allowed: ${ALLOWED_PAYMENT_METHODS.join(", ")}`
      );
    }

    // ── Validate product ids ──────────────────────────────────────────────
    if (!Array.isArray(selectedProductIds) || selectedProductIds.length === 0) {
      throw new ApiError(400, "No products selected");
    }
    const uniqueIds = [...new Set(selectedProductIds)];

    // ── Fetch Cart ────────────────────────────────────────────────────────
    const cart = await Cart.findOne({ userId: buyerId }).session(session);
    if (!cart || cart.items.length === 0)
      throw new ApiError(400, "Cart is empty");

    const selectedItems = cart.items.filter((item) =>
      uniqueIds.includes(item.productId.toString())
    );
    if (selectedItems.length === 0)
      throw new ApiError(400, "Selected items not found in cart");

    // ── Fetch Products ────────────────────────────────────────────────────
    const products = await Product.find({
      _id: { $in: selectedItems.map((i) => i.productId) },
      approvalStatus: "APPROVED",
      isActive: true,
    }).session(session);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    // ── Determine minDeliveryDays across all products ─────────────────────
    // Buyer cannot schedule an order earlier than the vendor's minimum delivery days
    const maxMinDeliveryDays = Math.max(
      ...products.map((p) => p.minDeliveryDays || 1)
    );

    // ── Validate SCHEDULED type ───────────────────────────────────────────
    if (advancedOrderType === "SCHEDULED") {
      if (!scheduledDate)
        throw new ApiError(
          400,
          "scheduledDate is required for SCHEDULED orders"
        );
      const scheduled = new Date(scheduledDate);
      if (isNaN(scheduled.getTime()))
        throw new ApiError(400, "Invalid scheduledDate format");

      const minAllowedDate = new Date();
      minAllowedDate.setDate(minAllowedDate.getDate() + maxMinDeliveryDays);

      if (scheduled < minAllowedDate) {
        throw new ApiError(
          400,
          `Scheduled date must be at least ${maxMinDeliveryDays} day(s) from today (vendor's minimum delivery time)`
        );
      }
    }

    // ── Validate INTERVAL type ────────────────────────────────────────────
    if (advancedOrderType === "INTERVAL") {
      if (!recurringIntervalDays || recurringIntervalDays < 1) {
        throw new ApiError(
          400,
          "recurringIntervalDays must be >= 1 for INTERVAL orders"
        );
      }
      if (recurringIntervalDays < maxMinDeliveryDays) {
        throw new ApiError(
          400,
          `Interval (${recurringIntervalDays} days) cannot be less than vendor's minimum delivery time (${maxMinDeliveryDays} days)`
        );
      }
      if (!maxOccurrences || maxOccurrences < 1) {
        throw new ApiError(
          400,
          "maxOccurrences must be >= 1 for INTERVAL orders"
        );
      }
      if (maxOccurrences > 365) {
        throw new ApiError(400, "maxOccurrences cannot exceed 365");
      }
    }

    // ── Validate each cart item ───────────────────────────────────────────
    let totalAmount = 0;
    const orderItems = [];
    const bulkStockOps = [];

    for (const item of selectedItems) {
      const product = productMap.get(item.productId.toString());
      if (!product) throw new ApiError(400, "Product unavailable");

      if (product.saleType === "B2B" && !req.user.isB2B) {
        throw new ApiError(
          403,
          `Product ${product.title} is available for B2B buyers only`
        );
      }

      if (item.quantity < product.minOrderQty) {
        throw new ApiError(
          400,
          `Minimum quantity not met for ${product.title}`
        );
      }

      if (product.maxOrderQty && item.quantity > product.maxOrderQty) {
        throw new ApiError(
          400,
          `Maximum quantity exceeded for ${product.title}`
        );
      }

      const _vendorDiscount = product.vendorDiscountPercent || 0;
      const _festivalDiscount = product.festivalDiscountPercent || 0;
      const _combined = Math.min(100, _vendorDiscount + _festivalDiscount);
      const _effectivePrice =
        _combined > 0
          ? Math.round(product.price * (1 - _combined / 100) * 100) / 100
          : product.price;

      if (Math.abs(item.priceAtTime - _effectivePrice) > 0.01) {
        throw new ApiError(
          400,
          `Price changed for ${product.title}. Please refresh cart.`
        );
      }

      // For INTERVAL orders, reserve stock for ALL occurrences
      const totalQtyNeeded =
        advancedOrderType === "INTERVAL"
          ? item.quantity * maxOccurrences
          : item.quantity;

      bulkStockOps.push({
        updateOne: {
          filter: { _id: product._id, stock: { $gte: totalQtyNeeded } },
          update: { $inc: { stock: -totalQtyNeeded } },
        },
      });

      totalAmount += item.priceAtTime * item.quantity;

      orderItems.push({
        productId: product._id,
        vendorId: product.vendorId,
        quantity: item.quantity,
        priceAtPurchase: item.priceAtTime,
      });
    }

    // ── Execute stock deduction ───────────────────────────────────────────
    const bulkResult = await Product.bulkWrite(bulkStockOps, { session });
    if (bulkResult.modifiedCount !== selectedItems.length) {
      throw new ApiError(
        400,
        advancedOrderType === "INTERVAL"
          ? "Insufficient stock to reserve for all scheduled deliveries. Please reduce occurrences or quantity."
          : "One or more items are out of stock. Please refresh your cart."
      );
    }

    // ── Apply coupon ──────────────────────────────────────────────────────
    let discountAmount = 0;
    let appliedCoupon = null;

    if (couponCode) {
      appliedCoupon = await Coupon.findOne({
        code: couponCode.toUpperCase().trim(),
        isActive: true,
      }).session(session);

      if (!appliedCoupon)
        throw new ApiError(400, "Invalid or inactive coupon code");
      if (appliedCoupon.expiresAt && new Date() > appliedCoupon.expiresAt)
        throw new ApiError(400, "Coupon has expired");
      if (
        appliedCoupon.usageLimit !== null &&
        appliedCoupon.usedCount >= appliedCoupon.usageLimit
      ) {
        throw new ApiError(400, "Coupon usage limit reached");
      }
      if (totalAmount < appliedCoupon.minOrderValue) {
        throw new ApiError(
          400,
          `Minimum order of ₹${appliedCoupon.minOrderValue} required for this coupon`
        );
      }
      if (appliedCoupon.discountType === "PERCENT") {
        discountAmount = Math.round(
          (totalAmount * appliedCoupon.discountValue) / 100
        );
        if (appliedCoupon.maxDiscount)
          discountAmount = Math.min(discountAmount, appliedCoupon.maxDiscount);
      } else {
        discountAmount = Math.min(appliedCoupon.discountValue, totalAmount);
      }
    }

    const finalAmount = Math.max(0, totalAmount - discountAmount);

    // ── Wallet payment ────────────────────────────────────────────────────
    let wallet = null;
    const isWalletPaid = paymentMethod === "TRADE_WALLET";

    if (isWalletPaid) {
      wallet = await TradeWallet.findOne({ userId: buyerId }).session(session);
      if (!wallet)
        throw new ApiError(400, "Wallet not found. Please add funds first.");
      const available = wallet.balance - wallet.locked;
      if (available < finalAmount) {
        throw new ApiError(
          400,
          `Insufficient wallet balance. Available: ₹${available.toFixed(2)}, Required: ₹${finalAmount.toFixed(2)}`
        );
      }
      wallet.balance -= finalAmount;
      await wallet.save({ session });
    }

    // ── Create base Order ─────────────────────────────────────────────────
    const maxDeliveryDays = Math.max(
      ...orderItems.map((oi) => {
        const p = productMap.get(oi.productId.toString());
        return p?.maxDeliveryDays || 5;
      })
    );
    const estimatedDeliveryDate = new Date();
    estimatedDeliveryDate.setDate(
      estimatedDeliveryDate.getDate() + maxDeliveryDays
    );

    const returnWindowEndsAt = new Date();
    returnWindowEndsAt.setDate(returnWindowEndsAt.getDate() + 7);

    const [order] = await Order.create(
      [
        {
          buyerId,
          items: orderItems,
          totalAmount: finalAmount,
          discountAmount,
          couponCode: appliedCoupon?.code,
          deliveryAddress: deliveryAddress || {},
          estimatedDeliveryDate,
          deliveryOtp: {
            code: String(Math.floor(1000 + Math.random() * 9000)),
            verified: false,
            verifiedAt: null,
          },
          deliveryTracking: [
            {
              status: "ORDER_PLACED",
              message: `Advanced order (${advancedOrderType}) placed successfully`,
              timestamp: new Date(),
            },
            ...(isWalletPaid
              ? [
                  {
                    status: "PAYMENT_CONFIRMED",
                    message: "Payment received via Trade Wallet",
                    timestamp: new Date(),
                  },
                ]
              : []),
          ],
          paymentMethod,
          orderStatus: isWalletPaid ? "CONFIRMED" : "PENDING_PAYMENT",
          paymentStatus: isWalletPaid ? "PAID" : "PENDING",
          returnWindowEndsAt,
        },
      ],
      { session }
    );

    if (isWalletPaid) {
      await WalletTransaction.create(
        [
          {
            userId: buyerId,
            type: "DEBIT",
            amount: finalAmount,
            description: `Advanced order payment #${order._id}`,
            status: "COMPLETED",
            orderId: order._id,
          },
        ],
        { session }
      );
    }

    if (appliedCoupon) {
      await Coupon.findByIdAndUpdate(
        appliedCoupon._id,
        { $inc: { usedCount: 1 } },
        { session }
      );
    }

    // ── Build AdvancedOrder record ────────────────────────────────────────
    let advancedOrderData = {
      orderId: order._id,
      userId: buyerId,
      orderType: advancedOrderType,
      totalOrderValue: finalAmount,
      paidAmount: isWalletPaid ? finalAmount : 0,
      remainingAmount: isWalletPaid ? 0 : finalAmount,
      stockReserved: true,
      minVendorDeliveryDays: maxMinDeliveryDays,
      status: "PENDING_APPROVAL",
      vendorApprovalStatus: "PENDING",
    };

    if (advancedOrderType === "SCHEDULED") {
      const scheduledDateObj = new Date(scheduledDate);
      advancedOrderData = {
        ...advancedOrderData,
        scheduledDate: scheduledDateObj,
        isRecurring: false,
        maxOccurrences: 1,
        deliverySchedules: [
          {
            occurrenceNumber: 1,
            scheduledDate: scheduledDateObj,
            status: "PENDING",
          },
        ],
      };
    } else {
      // INTERVAL — generate delivery schedule for all occurrences
      const firstDeliveryDate = new Date();
      firstDeliveryDate.setDate(
        firstDeliveryDate.getDate() + Number(recurringIntervalDays)
      );

      const schedules = [];
      for (let i = 0; i < maxOccurrences; i++) {
        const deliveryDate = new Date(firstDeliveryDate);
        deliveryDate.setDate(
          deliveryDate.getDate() + i * recurringIntervalDays
        );
        schedules.push({
          occurrenceNumber: i + 1,
          scheduledDate: deliveryDate,
          status: "PENDING",
        });
      }

      advancedOrderData = {
        ...advancedOrderData,
        isRecurring: true,
        recurringIntervalDays: Number(recurringIntervalDays),
        maxOccurrences: Number(maxOccurrences),
        nextExecutionDate: firstDeliveryDate,
        scheduledDate: firstDeliveryDate,
        deliverySchedules: schedules,
      };
    }

    const [advancedOrder] = await AdvancedOrder.create([advancedOrderData], {
      session,
    });

    // ── Remove purchased items from cart ──────────────────────────────────
    await Cart.updateOne(
      { userId: buyerId },
      { $pull: { items: { productId: { $in: uniqueIds } } } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    // ── Send confirmation email (non-blocking) ────────────────────────────
    try {
      const buyer = await User.findById(buyerId).select("email name").lean();
      if (buyer?.email) {
        const itemsForEmail = orderItems.map((oi) => {
          const p = productMap.get(oi.productId.toString());
          return {
            title: p?.title,
            quantity: oi.quantity,
            priceAtPurchase: oi.priceAtPurchase,
          };
        });
        sendOrderConfirmationEmail(buyer.email, buyer.name, {
          ...order.toObject(),
          items: itemsForEmail,
        }).catch((e) =>
          logger.error("[Email] Advanced order confirmation failed", e)
        );
      }
    } catch {}

    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          { order, advancedOrder },
          advancedOrderType === "SCHEDULED"
            ? `Scheduled order placed! Delivery on ${new Date(scheduledDate).toDateString()}`
            : `Interval order placed! ${maxOccurrences} deliveries every ${recurringIntervalDays} day(s)`
        )
      );
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});

// ── Get all advanced orders for buyer ──────────────────────────────────────
export const getMyAdvancedOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  let { page = 1, limit = 10, status, orderType } = req.query;
  page = Math.max(parseInt(page), 1);
  limit = Math.min(Math.max(parseInt(limit), 1), 50);

  const filter = { userId, isActive: true };
  if (status) filter.status = status;
  if (orderType) filter.orderType = orderType;

  const [advancedOrders, total] = await Promise.all([
    AdvancedOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({
        path: "orderId",
        select:
          "orderNumber orderStatus paymentStatus totalAmount items deliveryAddress",
        populate: { path: "items.productId", select: "title price" },
      })
      .lean(),
    AdvancedOrder.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        advancedOrders,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Advanced orders fetched successfully"
    )
  );
});

// ── Get single advanced order detail ──────────────────────────────────────
export const getAdvancedOrderDetail = asyncHandler(async (req, res) => {
  const { advancedOrderId } = req.params;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(advancedOrderId))
    throw new ApiError(400, "Invalid advanced order ID");

  const advancedOrder = await AdvancedOrder.findOne({
    _id: advancedOrderId,
    userId,
  })
    .populate({
      path: "orderId",
      select:
        "orderNumber orderStatus paymentStatus totalAmount items deliveryAddress estimatedDeliveryDate deliveryTracking",
      populate: [
        {
          path: "items.productId",
          select: "title price minDeliveryDays maxDeliveryDays",
        },
        { path: "items.vendorId", select: "shopName" },
      ],
    })
    .lean();

  if (!advancedOrder) throw new ApiError(404, "Advanced order not found");

  return res
    .status(200)
    .json(
      new ApiResponse(200, advancedOrder, "Advanced order details fetched")
    );
});

// ── Vendor: Get advanced orders for their products ─────────────────────────
export const getVendorAdvancedOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  let { page = 1, limit = 10, status, approvalStatus } = req.query;
  page = Math.max(parseInt(page), 1);
  limit = Math.min(Math.max(parseInt(limit), 1), 50);

  const vendor = await Vendor.findOne({ userId }).lean();
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  // Find orders that have this vendor's products
  const vendorOrders = await Order.find({ "items.vendorId": vendor._id })
    .select("_id")
    .lean();
  const orderIds = vendorOrders.map((o) => o._id);

  const filter = { orderId: { $in: orderIds } };
  if (status) filter.status = status;
  if (approvalStatus) filter.vendorApprovalStatus = approvalStatus;

  const [advancedOrders, total] = await Promise.all([
    AdvancedOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({
        path: "orderId",
        select:
          "orderNumber orderStatus totalAmount items buyerId deliveryAddress",
        populate: [
          { path: "items.productId", select: "title price" },
          { path: "buyerId", select: "name email phone" },
        ],
      })
      .lean(),
    AdvancedOrder.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        advancedOrders,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Vendor advanced orders fetched"
    )
  );
});

// ── Vendor: Approve or reject an advanced order ────────────────────────────
export const vendorReviewAdvancedOrder = asyncHandler(async (req, res) => {
  const { advancedOrderId } = req.params;
  const { action, rejectionReason } = req.body; // action: "APPROVE" | "REJECT"
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(advancedOrderId))
    throw new ApiError(400, "Invalid advanced order ID");
  if (!["APPROVE", "REJECT"].includes(action))
    throw new ApiError(400, "action must be APPROVE or REJECT");
  if (action === "REJECT" && !rejectionReason)
    throw new ApiError(400, "rejectionReason is required when rejecting");

  const vendor = await Vendor.findOne({ userId }).lean();
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  const advancedOrder = await AdvancedOrder.findById(advancedOrderId);
  if (!advancedOrder) throw new ApiError(404, "Advanced order not found");

  if (advancedOrder.vendorApprovalStatus !== "PENDING") {
    throw new ApiError(400, "Advanced order already reviewed");
  }

  // Verify this vendor owns the order
  const order = await Order.findOne({
    _id: advancedOrder.orderId,
    "items.vendorId": vendor._id,
  }).lean();
  if (!order)
    throw new ApiError(403, "You are not authorized to review this order");

  if (action === "APPROVE") {
    advancedOrder.vendorApprovalStatus = "APPROVED";
    advancedOrder.vendorApprovedAt = new Date();
    advancedOrder.status =
      advancedOrder.orderType === "SCHEDULED" ? "SCHEDULED" : "ACTIVE";
  } else {
    advancedOrder.vendorApprovalStatus = "REJECTED";
    advancedOrder.vendorRejectedAt = new Date();
    advancedOrder.vendorRejectionReason = rejectionReason;
    advancedOrder.status = "CANCELLED";
    advancedOrder.cancelledAt = new Date();
    advancedOrder.cancelledBy = "VENDOR";
    advancedOrder.isActive = false;

    // Restore stock
    const stockOps = order.items.map((item) => ({
      updateOne: {
        filter: { _id: item.productId },
        update: {
          $inc: {
            stock: item.quantity * (advancedOrder.maxOccurrences || 1),
          },
        },
      },
    }));
    await Product.bulkWrite(stockOps);

    // Refund if paid
    if (
      order.paymentStatus === "PAID" &&
      order.paymentMethod === "TRADE_WALLET"
    ) {
      const refundWallet = await TradeWallet.findOne({
        userId: advancedOrder.userId,
      });
      if (refundWallet) {
        refundWallet.balance += order.totalAmount;
        await refundWallet.save();
        await WalletTransaction.create({
          userId: advancedOrder.userId,
          type: "CREDIT",
          amount: order.totalAmount,
          description: `Refund: Advanced order #${order._id} rejected by vendor`,
          status: "COMPLETED",
          orderId: order._id,
        });
      }
    }
  }

  await advancedOrder.save();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        advancedOrder,
        `Advanced order ${action.toLowerCase()}d successfully`
      )
    );
});

// ── Vendor: Update delivery schedule status ────────────────────────────────
export const updateDeliveryScheduleStatus = asyncHandler(async (req, res) => {
  const { advancedOrderId, scheduleId } = req.params;
  const { status, notes } = req.body;
  const userId = req.user._id;

  const VALID_STATUSES = ["PROCESSING", "DELIVERED", "FAILED", "SKIPPED"];
  if (!VALID_STATUSES.includes(status)) {
    throw new ApiError(
      400,
      `Status must be one of: ${VALID_STATUSES.join(", ")}`
    );
  }

  const vendor = await Vendor.findOne({ userId }).lean();
  if (!vendor) throw new ApiError(404, "Vendor profile not found");

  const advancedOrder = await AdvancedOrder.findById(advancedOrderId);
  if (!advancedOrder) throw new ApiError(404, "Advanced order not found");

  const order = await Order.findOne({
    _id: advancedOrder.orderId,
    "items.vendorId": vendor._id,
  }).lean();
  if (!order) throw new ApiError(403, "Not authorized");

  const schedule = advancedOrder.deliverySchedules.id(scheduleId);
  if (!schedule) throw new ApiError(404, "Delivery schedule not found");

  schedule.status = status;
  schedule.notes = notes;
  if (status === "DELIVERED") {
    schedule.deliveredAt = new Date();
    advancedOrder.executionCount = (advancedOrder.executionCount || 0) + 1;
    advancedOrder.lastExecutedAt = new Date();

    // Update next execution date
    const pendingSchedules = advancedOrder.deliverySchedules.filter(
      (s) => s.status === "PENDING" && s._id.toString() !== scheduleId
    );
    advancedOrder.nextExecutionDate =
      pendingSchedules.length > 0
        ? pendingSchedules.sort((a, b) => a.scheduledDate - b.scheduledDate)[0]
            .scheduledDate
        : null;

    // Check if all delivered
    const allDone = advancedOrder.deliverySchedules.every((s) =>
      ["DELIVERED", "SKIPPED", "FAILED"].includes(s.status)
    );
    if (allDone) {
      advancedOrder.status = "COMPLETED";
      advancedOrder.isActive = false;
    } else {
      advancedOrder.status = "PARTIALLY_DELIVERED";
    }
  }

  await advancedOrder.save();

  return res
    .status(200)
    .json(new ApiResponse(200, advancedOrder, "Delivery schedule updated"));
});

// ── Buyer: Cancel advanced order ───────────────────────────────────────────
export const cancelAdvancedOrder = asyncHandler(async (req, res) => {
  const { advancedOrderId } = req.params;
  const { reason } = req.body;
  const userId = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(advancedOrderId))
    throw new ApiError(400, "Invalid advanced order ID");

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const advancedOrder = await AdvancedOrder.findOne({
      _id: advancedOrderId,
      userId,
    }).session(session);
    if (!advancedOrder) throw new ApiError(404, "Advanced order not found");

    if (["COMPLETED", "CANCELLED"].includes(advancedOrder.status)) {
      throw new ApiError(400, "Advanced order cannot be cancelled");
    }

    if (advancedOrder.status === "PARTIALLY_DELIVERED") {
      throw new ApiError(
        400,
        "Cannot cancel after deliveries have started. Please contact vendor."
      );
    }

    advancedOrder.status = "CANCELLED";
    advancedOrder.cancelledAt = new Date();
    advancedOrder.cancelledBy = "BUYER";
    advancedOrder.cancellationReason = reason;
    advancedOrder.isActive = false;

    // Restore pending-delivery stock
    const pendingOccurrences = advancedOrder.deliverySchedules.filter(
      (s) => s.status === "PENDING"
    ).length;

    const order = await Order.findById(advancedOrder.orderId).session(session);
    if (order) {
      const stockOps = order.items.map((item) => ({
        updateOne: {
          filter: { _id: item.productId },
          update: { $inc: { stock: item.quantity * pendingOccurrences } },
        },
      }));
      await Product.bulkWrite(stockOps, { session });

      // Refund for undelivered portion
      const deliveredCount = advancedOrder.executionCount || 0;
      const totalCount = advancedOrder.maxOccurrences || 1;
      const refundRatio = (totalCount - deliveredCount) / totalCount;
      const refundAmount =
        Math.round(order.totalAmount * refundRatio * 100) / 100;

      if (
        refundAmount > 0 &&
        order.paymentStatus === "PAID" &&
        order.paymentMethod === "TRADE_WALLET"
      ) {
        const refundWallet = await TradeWallet.findOne({ userId }).session(
          session
        );
        if (refundWallet) {
          refundWallet.balance += refundAmount;
          await refundWallet.save({ session });
          await WalletTransaction.create(
            [
              {
                userId,
                type: "CREDIT",
                amount: refundAmount,
                description: `Partial refund for cancelled advanced order #${order._id} (${deliveredCount}/${totalCount} delivered)`,
                status: "COMPLETED",
                orderId: order._id,
              },
            ],
            { session }
          );
        }
      }

      order.orderStatus = "CANCELLED";
      order.cancelledAt = new Date();
      await order.save({ session });
    }

    await advancedOrder.save({ session });
    await session.commitTransaction();
    session.endSession();

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          advancedOrder,
          "Advanced order cancelled successfully"
        )
      );
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});
