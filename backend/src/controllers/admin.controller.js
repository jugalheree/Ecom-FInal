import { Vendor } from "../models/vendor/Vendor.model.js";
import { User } from "../models/auth/User.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { VendorVerification } from "../models/vendor/VendorVerification.model.js";
import { Product } from "../models/product/Product.model.js";
import { Order } from "../models/order/Order.model.js";
import { Rating } from "../models/product/Rating.model.js";
import { DeliveryAssignment } from "../models/order/DeliveryAssignment.model.js";
import { WalletTransaction } from "../models/finance/WalletTransaction.model.js";
import mongoose from "mongoose";
import { Address } from "../models/user/Address.model.js";

// Get all vendor verification requests (Admin)
export const getPendingVendors = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const pendingVendors = await VendorVerification.aggregate([
    {
      $match: { status: "PENDING" },
    },

    {
      $lookup: {
        from: "vendors",
        localField: "vendorId",
        foreignField: "_id",
        as: "vendorDetails",
      },
    },

    { $unwind: "$vendorDetails" },

    {
      $lookup: {
        from: "users",
        localField: "vendorDetails.userId",
        foreignField: "_id",
        as: "userDetails",
      },
    },

    { $unwind: "$userDetails" },

    // Lookup docMeta (structured) from verification itself
    {
      $project: {
        _id: 1,
        name: "$userDetails.name",
        phone: "$userDetails.phone",
        email: "$userDetails.email",
        status: 1,
        createdAt: 1,
        updatedAt: 1,
        documents: 1,
        docMeta: 1,
        adminRemark: 1,
        vendorId: 1,
        shopName: "$vendorDetails.shopName",
        businessType: "$vendorDetails.businessType",
        panNumber: "$vendorDetails.panNumber",
        gstNumber: "$vendorDetails.gstNumber",
        shopLocation: "$vendorDetails.shopLocation",
        vendorScore: "$vendorDetails.vendorScore",
      },
    },

    { $sort: { createdAt: -1 } },
    { $skip: skip },
    { $limit: limit },
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        pendingVendors,
        "Pending vendor verifications fetched successfully"
      )
    );
});

// Approve Vendor Verification Request (Admin)
export const approveVendor = asyncHandler(async (req, res) => {
  // Get the vendorId first from params
  const { vendorId } = req.params;

  // find the vendor now from database by vendorId and status should be pending
  const vendor = await Vendor.findById(vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  const verification = await VendorVerification.findOne({ vendorId });

  if (!verification) {
    throw new ApiError(404, "Vendor verification record not found");
  }

  // Update the vendor verification status to approved
  await Vendor.findByIdAndUpdate(vendorId, {
    isActive: true,
  });

  await VendorVerification.findOneAndUpdate(
    { vendorId },
    {
      status: "VERIFIED",
      adminRemark: null,
      verifiedBy: req.user._id,
    }
  );

  return res
    .status(200)
    .json(
      new ApiResponse(200, null, "Vendor verification approved successfully")
    );
});

// Reject Vendor Verification with remark
export const rejectVendor = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const { adminRemark } = req.body;

  //find the vendor first.
  const vendor = await Vendor.findById(vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  const verification = await VendorVerification.findOne({ vendorId });

  if (!verification) {
    throw new ApiError(404, "Vendor verification record not found");
  }

  //Update the vendor verification status to rejected
  await VendorVerification.findOneAndUpdate(
    { vendorId },
    {
      status: "REJECTED",
      adminRemark: adminRemark,
      verifiedBy: req.user._id,
    }
  );

  return res
    .status(200)
    .json(
      new ApiResponse(200, null, "Vendor verification rejected successfully")
    );
});

// Get all pending products for approval (Admin)
export const getPendingProducts = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const filter = { approvalStatus: "PENDING" };

  const total = await Product.countDocuments(filter);

  const products = await Product.find(filter)
    .populate("vendorId", "shopName")
    .populate("categoryId", "name")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        total,
        page,
        pages: Math.ceil(total / limit),
        products,
      },
      "Pending products fetched successfully"
    )
  );
});

// approving pending product
export const approvedProduct = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!productId) {
    throw new ApiError(404, " product id is missing");
  }

  const product = Product.findById(productId);

  if (!product) {
    throw new ApiError(404,"Product not found");
  }

  await Product.findByIdAndUpdate(
    productId,
    {
      approvalStatus: "APPROVED",
      isApproved: true,
      adminRemark: null,
    },
    { new: true }
  );

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Product approved successfully"));
});



// rejecting pending product 
export const rejectProduct = asyncHandler(async (req,res)=> {
  const { productId } = req.params;
  const { adminRemark } = req.body;

  if(!adminRemark){
    throw new ApiError(400,"Admin remark is required");
  }

  const product = await Product.findById(productId);

  if(!product){
    throw new ApiError(404,"Product is not found");
  }

  await Product.findByIdAndUpdate(
    productId,
    {
      approvalStatus: "REJECTED",
      isApproved: false,
      adminRemark: adminRemark,
    },
    { new: true }
  );

  return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          null,
          "Product rejected successfully"
        )
      );
});



// Get admin dashboard data
export const getAdminDashboard = asyncHandler(async (req, res) => {

  const { range = "month" } = req.query;

  const now = new Date();
  let startDate;

  // Dynamic date range
  if (range === "today") {
    startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
  } else if (range === "week") {
    startDate = new Date();
    startDate.setDate(now.getDate() - 7);
  } else {
    // default = month
    startDate = new Date();
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);
  }

  const [
    totalUsers,
    totalVendors,
    approvedVendors,
    pendingVendors,
    totalOrders,
    periodOrders,
    revenueData,
    totalRevenueData,
    activeProducts,
    pendingProducts,
    recentOrders,
    orderStatusStats,
    topProducts
  ] = await Promise.all([

    User.countDocuments(),

    Vendor.countDocuments(),

    VendorVerification.countDocuments({ status: "VERIFIED" }),

    VendorVerification.countDocuments({ status: "PENDING" }),

    Order.countDocuments(),

    Order.countDocuments({
      createdAt: { $gte: startDate }
    }),

    // Revenue in selected range
    Order.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          paymentStatus: "SUCCESS"
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$totalAmount" }
        }
      }
    ]),

    // Total revenue
    Order.aggregate([
      {
        $match: { paymentStatus: "SUCCESS" }
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$totalAmount" }
        }
      }
    ]),

    Product.countDocuments({
      isActive: true,
      approvalStatus: "APPROVED"
    }),

    Product.countDocuments({
      approvalStatus: "PENDING"
    }),

    Order.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .select("totalAmount orderStatus createdAt")
      .lean(),

    // Order status breakdown
    Order.aggregate([
      {
        $group: {
          _id: "$orderStatus",
          count: { $sum: 1 }
        }
      }
    ]),

    // Top selling products
    Order.aggregate([
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          totalSold: { $sum: "$items.quantity" }
        }
      },
      { $sort: { totalSold: -1 } },
      { $limit: 5 }
    ])

  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        overview: {
          totalUsers,
          totalVendors,
          approvedVendors,
          pendingVendors,
          totalOrders,
          activeProducts,
          pendingProducts
        },

        revenue: {
          current: revenueData[0]?.total || 0,
          total: totalRevenueData[0]?.total || 0
        },

        orders: {
          total: totalOrders,
          currentPeriod: periodOrders,
          statusBreakdown: orderStatusStats
        },

        topProducts,

        recentOrders

      },
      "Admin dashboard data fetched successfully"
    )
  );

});




// all user list with their roles
export const getAllUsers = asyncHandler(async (req, res) => {

  let { page = 1, limit = 10, role, search, sort = "newest" } = req.query;

  page = parseInt(page) || 1;
  limit = parseInt(limit) || 10;

  const filter = {};

  if (role) {
    filter.role = role;
  }

  if (search) {
    const regex = new RegExp(search, "i");
    filter.$or = [
      { name: regex },
      { email: regex },
      { phone: regex }
    ];
  }

  // Sorting
  let sortOption = {};
  if (sort === "oldest") sortOption = { createdAt: 1 };
  else sortOption = { createdAt: -1 };

  const users = await User.find(filter)
    .select("-password -refreshToken")
    .sort(sortOption)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  const userIds = users.map(u => u._id);

  const orderStats = await Order.aggregate([
    { $match: { buyerId: { $in: userIds } } },
    {
      $group: {
        _id: "$buyerId",
        totalOrders: { $sum: 1 },
        totalSpent: { $sum: "$totalAmount" }
      }
    }
  ]);

  const statsMap = {};
  orderStats.forEach(stat => {
    statsMap[stat._id.toString()] = stat;
  });

  const result = users.map(user => ({
    ...user,
    totalOrders: statsMap[user._id]?.totalOrders || 0,
    totalSpent: statsMap[user._id]?.totalSpent || 0
  }));

  const totalUsers = await User.countDocuments(filter);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        users: result,
        pagination: {
          totalUsers,
          currentPage: page,
          totalPages: Math.ceil(totalUsers / limit),
          limit
        }
      },
      "Users fetched successfully"
    )
  );

});





// all details about user — role-aware (BUYER / VENDOR / EMPLOYEE / ADMIN)
export const getUserDetails = asyncHandler(async (req, res) => {

  const { userId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ApiError(400, "Invalid user id");
  }

  const user = await User.findById(userId)
    .select("-password -refreshToken")
    .lean();

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const uid       = new mongoose.Types.ObjectId(userId);
  const isVendor  = user.role === "VENDOR";
  const isEmployee = user.role === "EMPLOYEE";

  // Pre-fetch vendor doc (needed for VENDOR queries)
  const vendorDoc = isVendor
    ? await Vendor.findOne({ userId: uid })
        .populate("businessAddresses")
        .lean()
    : null;

  // ─── BUYER data (always fetched — even vendors place orders) ───────────
  const [
    addresses,
    buyerOrders,
    buyerStats,
    buyerRatingsGiven,
    buyerRatingsReceived,
  ] = await Promise.all([
    Address.find({ userId: uid }).lean(),

    Order.find({ buyerId: uid })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate("items.productId", "title price")
      .populate("items.vendorId", "shopName")
      .lean(),

    Order.aggregate([
      { $match: { buyerId: uid } },
      {
        $group: {
          _id: null,
          totalOrders:    { $sum: 1 },
          totalSpent:     { $sum: "$totalAmount" },
          deliveredCount: { $sum: { $cond: [{ $eq: ["$orderStatus", "DELIVERED"] }, 1, 0] } },
          cancelledCount: { $sum: { $cond: [{ $eq: ["$orderStatus", "CANCELLED"] }, 1, 0] } },
          returnedCount:  { $sum: { $cond: [{ $eq: ["$orderStatus", "RETURNED"] }, 1, 0] } },
        },
      },
    ]),

    // Ratings the buyer has given
    Rating.find({ reviewerId: uid, isActive: true })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),

    // Ratings the buyer has received (as a buyer)
    Rating.find({ buyerId: uid, isActive: true })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  // ─── VENDOR data ────────────────────────────────────────────────────────
  let vendorData = null;
  if (isVendor && vendorDoc) {
    const vid = vendorDoc._id;

    const [
      vendorProducts,
      vendorProductCount,
      vendorCategoryBreakdown,
      vendorOrderStats,
      vendorRecentOrders,
      vendorVerification,
      vendorRatings,
      vendorRatingStats,
    ] = await Promise.all([
      // Last 20 products with category
      Product.find({ vendorId: vid })
        .select("title price stock approvalStatus categoryId createdAt")
        .populate("categoryId", "name")
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),

      // Total product count
      Product.countDocuments({ vendorId: vid }),

      // Products grouped by category
      Product.aggregate([
        { $match: { vendorId: vid } },
        {
          $lookup: {
            from: "categories",
            localField: "categoryId",
            foreignField: "_id",
            as: "cat",
          },
        },
        { $unwind: { path: "$cat", preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: "$cat.name",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      // Revenue & order stats
      Order.aggregate([
        { $unwind: "$items" },
        { $match: { "items.vendorId": vid } },
        {
          $group: {
            _id: null,
            totalOrders:  { $sum: 1 },
            totalRevenue: { $sum: "$items.priceAtPurchase" },
            deliveredRevenue: {
              $sum: {
                $cond: [
                  { $eq: ["$orderStatus", "DELIVERED"] },
                  "$items.priceAtPurchase",
                  0,
                ],
              },
            },
          },
        },
      ]),

      // Recent 10 orders for vendor
      Order.find({ "items.vendorId": vid })
        .select("orderNumber totalAmount orderStatus createdAt buyerId")
        .populate("buyerId", "name email phone")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),

      // Verification status
      VendorVerification.findOne({ vendorId: vid })
        .select("status adminRemark createdAt updatedAt")
        .lean(),

      // Recent vendor ratings
      Rating.find({ vendorId: vid, targetType: "VENDOR", isActive: true })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),

      // Vendor rating stats
      Rating.aggregate([
        { $match: { vendorId: vid, targetType: "VENDOR", isActive: true } },
        {
          $group: {
            _id: null,
            avgRating:    { $avg: "$stars" },
            totalRatings: { $sum: 1 },
          },
        },
      ]),
    ]);

    vendorData = {
      vendorProfile: vendorDoc,
      verification: vendorVerification || null,
      products: {
        list: vendorProducts,
        totalCount: vendorProductCount,
        byCategory: vendorCategoryBreakdown,
      },
      orders: {
        recent: vendorRecentOrders,
        stats: vendorOrderStats[0] || { totalOrders: 0, totalRevenue: 0, deliveredRevenue: 0 },
      },
      ratings: {
        list: vendorRatings,
        stats: vendorRatingStats[0]
          ? {
              avgRating: Math.round(vendorRatingStats[0].avgRating * 10) / 10,
              totalRatings: vendorRatingStats[0].totalRatings,
            }
          : { avgRating: 0, totalRatings: 0 },
      },
    };
  }

  // ─── DELIVERY BOY (EMPLOYEE) data ────────────────────────────────────────
  let deliveryData = null;
  if (isEmployee) {
    const [
      assignments,
      deliveryStats,
      recentAssignments,
    ] = await Promise.all([
      // All assignments count breakdown
      DeliveryAssignment.aggregate([
        { $match: { deliveryPersonId: uid } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      // Overall stats
      DeliveryAssignment.aggregate([
        { $match: { deliveryPersonId: uid } },
        {
          $group: {
            _id: null,
            totalAssigned:  { $sum: 1 },
            totalDelivered: { $sum: { $cond: [{ $eq: ["$status", "DELIVERED"] }, 1, 0] } },
            totalFailed:    { $sum: { $cond: [{ $eq: ["$status", "FAILED"] }, 1, 0] } },
            totalPending:   {
              $sum: {
                $cond: [
                  { $in: ["$status", ["ASSIGNED", "ACCEPTED", "PICKED_UP", "OUT_FOR_DELIVERY"]] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),

      // Recent 20 assignments with order details
      DeliveryAssignment.find({ deliveryPersonId: uid })
        .sort({ createdAt: -1 })
        .limit(20)
        .populate({
          path: "orderId",
          select: "orderNumber totalAmount orderStatus createdAt deliveryAddress",
          populate: { path: "buyerId", select: "name phone" },
        })
        .lean(),
    ]);

    // Compute success rate
    const stats = deliveryStats[0] || {
      totalAssigned: 0, totalDelivered: 0, totalFailed: 0, totalPending: 0,
    };
    const successRate =
      stats.totalAssigned > 0
        ? Math.round((stats.totalDelivered / stats.totalAssigned) * 100)
        : 0;

    deliveryData = {
      stats: { ...stats, successRate },
      statusBreakdown: assignments,
      recentAssignments,
    };
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        user,
        addresses,

        // Buyer section (shown for all roles — everyone can be a buyer)
        buyerData: {
          recentOrders: buyerOrders,
          stats: buyerStats[0] || {
            totalOrders: 0, totalSpent: 0,
            deliveredCount: 0, cancelledCount: 0, returnedCount: 0,
          },
          ratingsGiven:    buyerRatingsGiven,
          ratingsReceived: buyerRatingsReceived,
          buyerScore: user.buyerScore ?? 100,
        },

        // Vendor section (only for VENDOR role)
        vendorData,

        // Delivery boy section (only for EMPLOYEE role)
        deliveryData,
      },
      "User details fetched successfully"
    )
  );

});

// ── Get All Orders (Admin) ─────────────────────────────────────────────────
export const getAllOrders = asyncHandler(async (req, res) => {
  let { page = 1, limit = 20, status, search } = req.query;
  page = parseInt(page) || 1;
  limit = parseInt(limit) || 20;

  const filter = {};
  if (status) filter.orderStatus = status;
  if (search) filter.orderNumber = { $regex: search, $options: "i" };

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: "buyerId",           select: "name email phone role" })
      .populate({ path: "items.productId",   select: "title price stock" })
      .populate({ path: "items.vendorId",    select: "shopName businessType" })
      .lean(),
    Order.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(200, {
      orders,
      pagination: { total, currentPage: page, totalPages: Math.ceil(total / limit), limit },
    }, "Orders fetched successfully")
  );
});


// ── Get Single Order Detail (Admin) ──────────────────────────────────────
export const getOrderDetail = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(orderId)) throw new ApiError(400, "Invalid order ID");

  const order = await Order.findById(orderId)
    .populate({ path: "buyerId", select: "name email phone role isBlocked" })
    .populate({
      path: "items.productId",
      select: "title price stock description categoryId images",
      populate: { path: "categoryId", select: "name" },
    })
    .populate({
      path: "items.vendorId",
      select: "shopName businessType userId panNumber gstNumber",
      populate: { path: "userId", select: "name email phone" },
    })
    .lean();

  if (!order) throw new ApiError(404, "Order not found");

  // Fetch delivery assignment (delivery boy info)
  const assignment = await DeliveryAssignment.findOne({ orderId })
    .sort({ createdAt: -1 })
    .populate({ path: "deliveryPersonId", select: "name email phone" })
    .populate({ path: "assignedBy", select: "name email" })
    .lean();

  // Fetch the wallet transaction for this order (the "transaction ID")
  const walletTxn = await WalletTransaction.findOne({ orderId })
    .sort({ createdAt: 1 })
    .lean();

  // Fetch product images for each item
  const { ProductImage } = await import("../models/product/ProductImage.model.js");
  const productIds = order.items.map(i => i.productId?._id).filter(Boolean);
  const allImages = await ProductImage.find({ productId: { $in: productIds }, isActive: true })
    .sort({ isPrimary: -1, order: 1 })
    .lean();

  // Attach images to each item
  const itemsWithImages = order.items.map(item => {
    const pid = item.productId?._id?.toString();
    const imgs = allImages.filter(img => img.productId?.toString() === pid);
    return { ...item, productImages: imgs };
  });

  return res.status(200).json(
    new ApiResponse(200, {
      order: { ...order, items: itemsWithImages },
      deliveryAssignment: assignment || null,
      walletTransaction: walletTxn ? {
        transactionId: walletTxn._id,
        type: walletTxn.type,
        amount: walletTxn.amount,
        status: walletTxn.status,
        description: walletTxn.description,
        createdAt: walletTxn.createdAt,
      } : null,
    }, "Order detail fetched successfully")
  );
});


// ── Block / Unblock User (Admin) ──────────────────────────────────────────
export const toggleBlockUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(userId)) throw new ApiError(400, "Invalid user ID");

  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, "User not found");
  if (user.role === "ADMIN") throw new ApiError(403, "Cannot block an admin");

  user.isBlocked = !user.isBlocked;
  await user.save({ validateBeforeSave: false });

  return res.status(200).json(
    new ApiResponse(200, { isBlocked: user.isBlocked }, `User ${user.isBlocked ? "blocked" : "unblocked"} successfully`)
  );
});


// ── Get all approved vendors (Admin) ─────────────────────────────────────
export const getAllVendors = asyncHandler(async (req, res) => {
  let { page = 1, limit = 20, search } = req.query;
  page = parseInt(page) || 1;
  limit = parseInt(limit) || 20;

  const matchStage = {};
  if (search) matchStage.shopName = { $regex: search, $options: "i" };

  const vendors = await Vendor.find(matchStage)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate({ path: "userId", select: "name email phone isBlocked" })
    .lean();

  const total = await Vendor.countDocuments(matchStage);

  return res.status(200).json(
    new ApiResponse(200, {
      vendors,
      pagination: { total, currentPage: page, totalPages: Math.ceil(total / limit), limit },
    }, "Vendors fetched successfully")
  );
});


// ── Delete User (Admin) ────────────────────────────────────────────────────
export const deleteUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(userId)) throw new ApiError(400, "Invalid user ID");

  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, "User not found");
  if (user.role === "ADMIN") throw new ApiError(403, "Cannot delete an admin account");

  await User.findByIdAndDelete(userId);

  return res.status(200).json(new ApiResponse(200, null, "User deleted successfully"));
});

// ── Cleanup incomplete vendor registrations ────────────────────────────────
// Users who registered as VENDOR but never completed VendorSetup 
// (no Vendor document exists for them)
export const cleanupIncompleteVendors = asyncHandler(async (req, res) => {
  const { dryRun = true } = req.query;

  const vendorUsers = await User.find({ role: "VENDOR" }).select("_id name email createdAt").lean();
  
  const incomplete = [];
  for (const u of vendorUsers) {
    const hasVendor = await Vendor.findOne({ userId: u._id }).lean();
    if (!hasVendor) incomplete.push(u);
  }

  if (dryRun === "false" && incomplete.length > 0) {
    const ids = incomplete.map(u => u._id);
    await User.deleteMany({ _id: { $in: ids } });
    return res.status(200).json(
      new ApiResponse(200, { deleted: incomplete.length, users: incomplete }, `Deleted ${incomplete.length} incomplete vendor registrations`)
    );
  }

  return res.status(200).json(
    new ApiResponse(200, { count: incomplete.length, users: incomplete, dryRun: dryRun !== "false" },
      `Found ${incomplete.length} incomplete vendor registrations${dryRun !== "false" ? " (dry run — pass ?dryRun=false to delete)" : ""}`)
  );
});


// ── Get Vendor Details (Admin) ─────────────────────────────────────────────
export const getVendorDetails = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(vendorId)) throw new ApiError(400, "Invalid vendor ID");

  const vendor = await Vendor.findById(vendorId)
    .populate({ path: "userId", select: "name email phone isBlocked createdAt lastLoginAt" })
    .lean();
  if (!vendor) throw new ApiError(404, "Vendor not found");

  const [products, orders, verification] = await Promise.all([
    Product.find({ vendorId }).select("title price approvalStatus stock createdAt").sort({ createdAt: -1 }).limit(10).lean(),
    Order.find({ "items.vendorId": vendorId }).select("orderNumber totalAmount orderStatus createdAt").sort({ createdAt: -1 }).limit(10).lean(),
    VendorVerification.findOne({ vendorId }).select("status documents adminRemark createdAt").lean(),
  ]);

  const totalRevenue = await Order.aggregate([
    { $unwind: "$items" },
    { $match: { "items.vendorId": new mongoose.Types.ObjectId(vendorId), orderStatus: "DELIVERED" } },
    { $group: { _id: null, total: { $sum: "$items.totalPrice" } } },
  ]);

  return res.status(200).json(new ApiResponse(200, {
    vendor,
    verification,
    products,
    recentOrders: orders,
    stats: {
      totalProducts: await Product.countDocuments({ vendorId }),
      totalOrders: await Order.countDocuments({ "items.vendorId": new mongoose.Types.ObjectId(vendorId) }),
      totalRevenue: totalRevenue[0]?.total || 0,
    },
  }, "Vendor details fetched"));
});


// ── Get Product Details (Admin) ─────────────────────────────────────────────
export const getProductDetails = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(productId)) throw new ApiError(400, "Invalid product ID");

  const product = await Product.findById(productId)
    .populate({
      path: "vendorId",
      select: "shopName businessType panNumber gstNumber vendorType orgOwnerName orgOwnerPhone approvalStatus userId",
      populate: { path: "userId", select: "name email phone" },
    })
    .populate("categoryId", "name")
    .lean();
  if (!product) throw new ApiError(404, "Product not found");

  // Fetch product images from separate ProductImage collection
  const { ProductImage } = await import("../models/product/ProductImage.model.js");
  const images = await ProductImage.find({ productId, isActive: true })
    .sort({ isPrimary: -1, order: 1 })
    .lean();

  return res.status(200).json(new ApiResponse(200, { product: { ...product, images } }, "Product details fetched"));
});