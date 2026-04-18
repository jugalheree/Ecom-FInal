import mongoose from "mongoose";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { Category } from "../models/product/Category.model.js";
import { Product } from "../models/product/Product.model.js";
import { ProductImage } from "../models/product/ProductImage.model.js";
import { Vendor } from "../models/vendor/Vendor.model.js";
import { Address } from "../models/user/Address.model.js";
import { ProductAttributeValue } from "../models/product/ProductAttributeValue.model.js";
import { CategoryAttribute } from "../models/product/CategoryAttribute.js";
import { getDistance, calculateETA, getDeliveryTag } from "../utils/eta.js";

// Get category tree
export const getCategoryTree = asyncHandler(async (req, res) => {
  // Fetch active categories
  const categories = await Category.find({ isActive: true })
    .select("name slug parentCategory level")
    .sort({ level: 1, name: 1 })
    .lean();

  // If DB somehow fails
  if (!categories) {
    throw new ApiError(500, "Failed to fetch categories");
  }

  // If no categories exist
  if (!categories.length) {
    return res
      .status(200)
      .json(new ApiResponse(200, [], "No categories found"));
  }

  const categoryMap = {};
  const tree = [];

  // Create category map
  categories.forEach((cat) => {
    const id = cat._id.toString();

    categoryMap[id] = {
      _id: id,
      name: cat.name,
      slug: cat.slug,
      parentCategory: cat.parentCategory ? cat.parentCategory.toString() : null,
      level: cat.level,
      children: [],
      hasChildren: false,
    };
  });

  // Build tree structure
  categories.forEach((cat) => {
    const id = cat._id.toString();
    const parentId = cat.parentCategory ? cat.parentCategory.toString() : null;

    if (parentId && categoryMap[parentId]) {
      categoryMap[parentId].children.push(categoryMap[id]);
      categoryMap[parentId].hasChildren = true;
    } else {
      tree.push(categoryMap[id]);
    }
  });

  return res
    .status(200)
    .json(new ApiResponse(200, tree, "Category tree fetched successfully"));
});

// Helper function to get all child category IDs recursively
const getAllChildCategories = async (categoryId) => {
  const categories = await Category.find({ isActive: true })
    .select("_id parentCategory")
    .lean();

  const categoryMap = {};
  const childrenMap = {};

  categories.forEach((cat) => {
    categoryMap[cat._id.toString()] = cat;
  });

  categories.forEach((cat) => {
    const parent = cat.parentCategory?.toString();

    if (parent) {
      if (!childrenMap[parent]) {
        childrenMap[parent] = [];
      }

      childrenMap[parent].push(cat._id.toString());
    }
  });

  const result = [];
  const stack = [categoryId];

  while (stack.length) {
    const current = stack.pop();
    result.push(current);

    if (childrenMap[current]) {
      stack.push(...childrenMap[current]);
    }
  }

  return result;
};





// Get products by category with pagination and sorting
export const getProductsByCategory = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;

  let { page = 1, limit = 20, sort = "newest" } = req.query;

  page = parseInt(page);
  limit = parseInt(limit);

  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new ApiError(400, "Invalid category id");
  }

  const category = await Category.findById(categoryId).lean();

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  const categoryIds = await getAllChildCategories(categoryId);

  let sortOption = {};

  switch (sort) {
    case "price_low_high":
      sortOption = { price: 1 };
      break;

    case "price_high_low":
      sortOption = { price: -1 };
      break;

    case "newest":
      sortOption = { createdAt: -1 };
      break;

    default:
      sortOption = { createdAt: -1 };
  }

  const query = {
    categoryId: { $in: categoryIds },
    isActive: true,
    approvalStatus: "APPROVED",
    stock: { $gt: 0 },
  };

  // Main marketplace is B2C only — always exclude B2B-only products
  query.saleType = { $in: ["B2C", "BOTH"] };

  const totalProducts = await Product.countDocuments(query);

  const products = await Product.find(query)
    .sort(sortOption)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  const productIds = products.map((p) => p._id);

  const images = await ProductImage.find({
    productId: { $in: productIds },
    isPrimary: true,
  }).lean();

  const imageMap = {};

  images.forEach((img) => {
    imageMap[img.productId.toString()] = img.imageUrl;
  });

  const result = products.map((product) => ({
    ...product,
    image: imageMap[product._id.toString()] || null,
  }));

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        products: result,
        pagination: {
          totalProducts,
          currentPage: page,
          totalPages: Math.ceil(totalProducts / limit),
          limit,
        },
      },
      "Products fetched successfully"
    )
  );
});




// filter options for category
export const getCategoryFilters = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new ApiError(400, "Invalid category id");
  }

  const category = await Category.findById(categoryId).lean();

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  const categoryIds = await getAllChildCategories(categoryId);

  const attributes = await CategoryAttribute.find({
    categoryId: { $in: categoryIds },
    isFilterable: true,
    isActive: true,
  }).lean();

  const products = await Product.find({
    categoryId: { $in: categoryIds },
    isActive: true,
    approvalStatus: "APPROVED",
    stock: { $gt: 0 },
  })
    .select("_id price")
    .lean();

  const productIds = products.map((p) => p._id);

  const attributeValues = await ProductAttributeValue.find({
    productId: { $in: productIds },
    isActive: true,
  }).lean();

  const filtersMap = {};

  attributes.forEach((attr) => {
    filtersMap[attr.code] = {
      code: attr.code,
      label: attr.label,
      type: attr.dataType,
      options: new Set(),
    };
  });

  attributeValues.forEach((val) => {
    if (filtersMap[val.attributeCode]) {
      filtersMap[val.attributeCode].options.add(val.value);
    }
  });

  const filters = Object.values(filtersMap).map((filter) => ({
    code: filter.code,
    label: filter.label,
    type: filter.type,
    options: Array.from(filter.options),
  }));

  let minPrice = Infinity;
  let maxPrice = 0;

  products.forEach((p) => {
    if (p.price < minPrice) minPrice = p.price;
    if (p.price > maxPrice) maxPrice = p.price;
  });

  const priceRange = products.length ? { min: minPrice, max: maxPrice } : null;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        filters,
        priceRange,
      },
      "Category filters fetched successfully"
    )
  );
});



// Get product details
export const getProductDetails = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Invalid product id");
  }

  const product = await Product.findOne({
    _id: productId,
    isActive: true,
    approvalStatus: "APPROVED",
  }).lean();

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const images = await ProductImage.find({
    productId: product._id,
    isActive: true,
  })
    .sort({ order: 1 })
    .lean();

  const primaryImage = images.find((img) => img.isPrimary) || null;

  const vendor = await Vendor.findOne({
    _id: product.vendorId,
    isActive: true,
  })
    .select("_id shopName businessType")
    .lean();

  const attributeValues = await ProductAttributeValue.find({
    productId: product._id,
  }).lean();

  // Fetch category attribute definitions to get labels
  const categoryAttrs = await CategoryAttribute.find({
    categoryId: product.categoryId,
    isActive: true,
  }).lean();
  const attrLabelMap = {};
  categoryAttrs.forEach((a) => { attrLabelMap[a.code] = { label: a.label, unit: a.unit }; });

  const attributes = attributeValues.map((av) => ({
    ...av,
    label: attrLabelMap[av.attributeCode]?.label || av.attributeCode,
    unit: attrLabelMap[av.attributeCode]?.unit || null,
  }));

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        product,
        primaryImage,
        images,
        attributes,
        vendor,
      },
      "Product details fetched successfully"
    )
  );
});



// similar or related products
export const getSimilarProducts = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Invalid product id");
  }

  const product = await Product.findOne({
    _id: productId,
    approvalStatus: "APPROVED",
    isActive: true,
  }).lean();

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const query = {
    categoryId: product.categoryId,
    _id: { $ne: product._id },
    approvalStatus: "APPROVED",
    isActive: true,
    stock: { $gt: 0 },
  };

  let similarProducts = await Product.find(query)
    .select("title price slug vendorId stock createdAt")
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();

    if (!similarProducts.length) {
      similarProducts = await Product.aggregate([
        {
          $match: {
            _id: { $ne: new mongoose.Types.ObjectId(productId) },
            approvalStatus: "APPROVED",
            isActive: true,
          },
        },
        { $sample: { size: 12 } },
      ]);
    }

  const productIds = similarProducts.map((p) => p._id);

  const images = await ProductImage.find({
    productId: { $in: productIds },
    isPrimary: true,
    isActive: true,
  }).lean();

  const imageMap = {};

  images.forEach((img) => {
    imageMap[img.productId.toString()] = img.imageUrl;
  });

  const result = similarProducts.map((p) => ({
    ...p,
    image: imageMap[p._id.toString()] || null,
  }));

  return res
    .status(200)
    .json(
      new ApiResponse(200, result, "Similar products fetched successfully")
    );
});




// search product api
export const searchProducts = asyncHandler(async (req, res) => {

  let { q, page = 1, limit = 20, sort, price_min, price_max, categoryId: directCategoryId } = req.query;

  if (!q || q.trim().length < 2) {
    throw new ApiError(400, "Search query must be at least 2 characters");
  }

  q = q.trim();

  page = parseInt(page);
  limit = parseInt(limit);

  // --- Step 1: If a direct categoryId was passed (from clicking a suggestion), use it immediately ---
  // Also find matched categories by name for text search fallback
  let matchedCategoryIds = [];

  if (directCategoryId && mongoose.Types.ObjectId.isValid(directCategoryId)) {
    // Use this category + all its children
    const childIds = await getAllChildCategories(directCategoryId.toString());
    matchedCategoryIds = [...new Set([directCategoryId, ...childIds])];
  } else {
    // --- Fallback: Find categories that match the search term by name ---
    const categoryRegex = new RegExp(q, "i");
    const matchedCategories = await Category.find({
      name: { $regex: categoryRegex },
      isActive: true,
    }).select("_id").lean();

    if (matchedCategories.length) {
      const allIds = await Promise.all(
        matchedCategories.map((c) => getAllChildCategories(c._id.toString()))
      );
      // Also include the matched parent categories themselves
      const parentIds = matchedCategories.map(c => c._id.toString());
      matchedCategoryIds = [...new Set([...parentIds, ...allIds.flat()])];
    }
  }

  // --- Step 2: Build base filters ---
  const baseFilter = {
    approvalStatus: "APPROVED",
    isActive: true,
    stock: { $gt: 0 },
  };

  if (price_min || price_max) {
    baseFilter.price = {};
    if (price_min) baseFilter.price.$gte = Number(price_min);
    if (price_max) baseFilter.price.$lte = Number(price_max);
  }

  // Main marketplace is B2C only
  baseFilter.saleType = { $in: ["B2C", "BOTH"] };

  // --- Step 3: Build combined query ---
  // Use regex for title matching in ALL cases — avoids $text index dependency
  // which throws 500 if the text index hasn't been built yet in MongoDB.
  const titleRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  let query;
  if (matchedCategoryIds.length) {
    // Category search: match by title regex OR by category membership
    query = {
      ...baseFilter,
      $or: [
        { title: { $regex: titleRegex } },
        { categoryId: { $in: matchedCategoryIds.map(id => new mongoose.Types.ObjectId(id)) } },
      ],
    };
  } else {
    // Pure keyword search: match title or description by regex
    query = {
      ...baseFilter,
      $or: [
        { title: { $regex: titleRegex } },
        { description: { $regex: titleRegex } },
      ],
    };
  }

  // --- Step 4: Sorting ---
  let sortOption = { createdAt: -1 }; // default: newest
  if (sort === "price_low_high") sortOption = { price: 1 };
  else if (sort === "price_high_low") sortOption = { price: -1 };

  const isCategorySearch = matchedCategoryIds.length > 0;

  // --- Step 5: Count + Fetch ---
  const totalProducts = await Product.countDocuments(query);
  const products = await Product.find(query)
    .sort(sortOption)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  const productIds = products.map(p => p._id);

  // Fetch primary images
  const images = await ProductImage.find({
    productId: { $in: productIds },
    isPrimary: true,
    isActive: true
  }).lean();

  const imageMap = {};
  images.forEach(img => {
    imageMap[img.productId.toString()] = img.imageUrl;
  });

  const result = products.map(p => ({
    _id: p._id,
    title: p.title,
    price: p.price,
    slug: p.slug,
    vendorId: p.vendorId,
    categoryId: p.categoryId,
    image: imageMap[p._id.toString()] || null
  }));

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        products: result,
        pagination: {
          totalProducts,
          currentPage: page,
          totalPages: Math.ceil(totalProducts / limit),
          limit
        },
        matchedCategories: matchedCategoryIds.length > 0,
      },
      "Search results fetched successfully"
    )
  );

});






// search suggestion api
export const getSearchSuggestions = asyncHandler(async (req, res) => {

  let { q } = req.query;

  if (!q || q.trim().length < 2) {
    throw new ApiError(400, "Minimum 2 characters required");
  }

  q = q.trim().toLowerCase();
  const regex = new RegExp(q, "i");

  // --- Run category and product searches in parallel ---
  const [categoryResults, regexResults] = await Promise.all([
    // 1. Category suggestions (both leaf and non-leaf)
    Category.find({ name: { $regex: regex }, isActive: true })
      .select("_id name isLeaf parentCategory")
      .limit(5)
      .lean(),

    // 2. Product partial match by title regex (no $text index needed)
    Product.find({
      title: { $regex: regex },
      approvalStatus: "APPROVED",
      isActive: true,
    })
      .select("title")
      .limit(8)
      .lean(),
  ]);

  // Build category suggestions with type tag
  const categorySuggestions = categoryResults.map((c) => ({
    type: "category",
    label: c.name,
    categoryId: c._id,
    isLeaf: c.isLeaf,
  }));

  // Build product suggestions (deduplicated)
  const uniqueProductTitles = [...new Set(regexResults.map((p) => p.title))].slice(0, 7);
  const productSuggestions = uniqueProductTitles.map((title) => ({
    type: "product",
    label: title,
  }));

  // Fuzzy fallback if very few results
  let fuzzySuggestions = [];
  if (categorySuggestions.length + productSuggestions.length < 4) {
    const fuzzyRegex = new RegExp(q.split("").join(".*"), "i");
    const fuzzyResults = await Product.find({
      title: { $regex: fuzzyRegex },
      approvalStatus: "APPROVED",
      isActive: true,
    })
      .select("title")
      .limit(5)
      .lean();

    const fuzzyTitles = fuzzyResults.map((p) => p.title).filter(
      (t) => !uniqueProductTitles.includes(t)
    );
    fuzzySuggestions = [...new Set(fuzzyTitles)].slice(0, 3).map((title) => ({
      type: "product",
      label: title,
    }));
  }

  // Merge: categories first, then products, then fuzzy
  const merged = [
    ...categorySuggestions,
    ...productSuggestions,
    ...fuzzySuggestions,
  ].slice(0, 10);

  return res.status(200).json(
    new ApiResponse(200, merged, "Suggestions fetched successfully")
  );

});








// all products 
export const getMarketplaceProducts = asyncHandler(async (req, res) => {

  let {
    categoryId,
    minPrice,
    maxPrice,
    sort = "newest",
    page = 1,
    limit = 20,
    lat,
    lng,
    radius,
  } = req.query;

  page = parseInt(page) || 1;
  limit = parseInt(limit) || 20;

  const filter = {
    approvalStatus: "APPROVED",
    isActive: true,
    stock: { $gt: 0 }
  };

  // Main marketplace is B2C only — always exclude B2B-only products
  filter.saleType = { $in: ["B2C", "BOTH"] };

  // Category filter (optional)
  if (categoryId) {
    if (!mongoose.Types.ObjectId.isValid(categoryId)) {
      throw new ApiError(400, "Invalid categoryId");
    }
    filter.categoryId = categoryId;
  }

  // Price filter
  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = Number(minPrice);
    if (maxPrice) filter.price.$lte = Number(maxPrice);
  }

  // ── Location filtering ──
  // If lat, lng, and radius (km) are provided, restrict products to vendors within that radius
  if (lat && lng && radius) {
    const buyerLat = parseFloat(lat);
    const buyerLng = parseFloat(lng);
    const radiusKm = parseFloat(radius);

    // Haversine formula to compute distance between two lat/lng points
    function haversineDistance(lat1, lng1, lat2, lng2) {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
          Math.cos((lat2 * Math.PI) / 180) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    // Fetch all addresses that have coordinates stored
    const addresses = await Address.find({
      "location.lat": { $exists: true, $ne: null },
      "location.lng": { $exists: true, $ne: null },
    }).select("userId location").lean();

    // Keep only addresses within the requested radius
    const nearbyUserIds = addresses
      .filter((a) =>
        haversineDistance(buyerLat, buyerLng, a.location.lat, a.location.lng) <= radiusKm
      )
      .map((a) => a.userId.toString());

    // Find active vendors whose userId is among those nearby addresses
    const nearbyVendors = await Vendor.find({
      userId: { $in: nearbyUserIds },
      isActive: true,
    }).select("_id").lean();

    filter.vendorId = { $in: nearbyVendors.map((v) => v._id) };
  }

  // Sorting
  let sortOption = {};

  switch (sort) {
    case "price_low_high":
      sortOption = { price: 1 };
      break;
    case "price_high_low":
      sortOption = { price: -1 };
      break;
    case "newest":
      sortOption = { createdAt: -1 };
      break;
    default:
      sortOption = { createdAt: -1 };
  }

  // Total count
  const totalProducts = await Product.countDocuments(filter);

  const products = await Product.find(filter)
    .sort(sortOption)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  const productIds = products.map(p => p._id);

  const images = await ProductImage.find({
    productId: { $in: productIds },
    isPrimary: true,
    isActive: true
  }).lean();

  const imageMap = {};

  images.forEach(img => {
    imageMap[img.productId.toString()] = img.imageUrl;
  });

  const result = products.map(p => {
    const vendorDiscount = p.vendorDiscountPercent || 0;
    const festivalDiscount = p.festivalDiscountPercent || 0;
    const combinedDiscount = Math.min(100, vendorDiscount + festivalDiscount);
    const effectivePrice = combinedDiscount > 0
      ? Math.round(p.price * (1 - combinedDiscount / 100) * 100) / 100
      : p.price;
    return {
      _id: p._id,
      title: p.title,
      price: p.price,
      effectivePrice,
      vendorDiscountPercent: vendorDiscount,
      festivalDiscountPercent: festivalDiscount,
      totalDiscountPercent: combinedDiscount,
      ratingScore: p.ratingScore || 0,
      stock: p.stock,
      slug: p.slug,
      image: imageMap[p._id.toString()] || null,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        products: result,
        pagination: {
          totalProducts,
          currentPage: page,
          totalPages: Math.ceil(totalProducts / limit),
          limit
        }
      },
      "Marketplace products fetched successfully"
    )
  );

});
// ── GET /api/marketplace/vendors — Public vendor listing sorted by fastest delivery ──
// Returns vendors with their stats, product count, sample images, and delivery info.
// Primary sort: deliverySpeedScore DESC (fastest first), secondary: vendorScore DESC.
export const getMarketplaceVendors = asyncHandler(async (req, res) => {
  let { page = 1, limit = 12, categoryId, city, q } = req.query;
  page  = parseInt(page)  || 1;
  limit = 12;

  // ── Resolve category IDs (include children) ───────────────────────────
  let resolvedCategoryIds = null;
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    const childIds = await getAllChildCategories(categoryId.toString());
    resolvedCategoryIds = [...new Set([categoryId, ...childIds])]
      .map((id) => new mongoose.Types.ObjectId(id));
  }

  // ── If category filter active: find vendor IDs that have matching products first ──
  let vendorIdsInCategory = null;
  if (resolvedCategoryIds) {
    const matchingVendorIds = await Product.distinct("vendorId", {
      categoryId: { $in: resolvedCategoryIds },
      isActive: true,
      approvalStatus: "APPROVED",
      stock: { $gt: 0 },
      saleType: { $in: ["B2C", "BOTH"] },
    });
    vendorIdsInCategory = matchingVendorIds;
  }

  // ── Build vendor filter ───────────────────────────────────────────────
  const vendorFilter = { isActive: true };

  if (vendorIdsInCategory) {
    vendorFilter._id = { $in: vendorIdsInCategory };
  }

  if (city && city.trim().length >= 2) {
    const cityRegex = new RegExp(city.trim(), "i");
    const addrsInCity = await Address.find({ city: cityRegex }).select("userId").lean();
    const userIds = [...new Set(addrsInCity.map((a) => a.userId?.toString()).filter(Boolean))];
    vendorFilter.userId = { $in: userIds };
  }

  if (q && q.trim().length >= 2) {
    vendorFilter.shopName = { $regex: new RegExp(q.trim(), "i") };
  }

  const totalVendors = await Vendor.countDocuments(vendorFilter);

  const vendors = await Vendor.find(vendorFilter)
    .sort({ deliverySpeedScore: -1, vendorScore: -1, createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate({ path: "businessAddresses", select: "city area state" })
    .lean();

  const vendorIds = vendors.map((v) => v._id);

  // ── Product count per vendor (respecting category filter + children) ──
  const productMatchFilter = {
    vendorId: { $in: vendorIds },
    isActive: true,
    approvalStatus: "APPROVED",
    stock: { $gt: 0 },
    saleType: { $in: ["B2C", "BOTH"] },
    ...(resolvedCategoryIds ? { categoryId: { $in: resolvedCategoryIds } } : {}),
  };

  const productCountPipeline = [
    { $match: productMatchFilter },
    { $group: { _id: "$vendorId", count: { $sum: 1 } } },
  ];

  const productImagesPipeline = [
    {
      $match: {
        vendorId: { $in: vendorIds },
        isActive: true,
        approvalStatus: "APPROVED",
        stock: { $gt: 0 },
        saleType: { $in: ["B2C", "BOTH"] },
      },
    },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$vendorId", productIds: { $push: "$_id" } } },
    { $project: { productIds: { $slice: ["$productIds", 4] } } },
  ];

  const [productCounts, productGroups] = await Promise.all([
    Product.aggregate(productCountPipeline),
    Product.aggregate(productImagesPipeline),
  ]);

  const countMap = {};
  productCounts.forEach((c) => { countMap[c._id.toString()] = c.count; });

  const allSampleProductIds = productGroups.flatMap((g) => g.productIds);
  const primaryImages = await ProductImage.find({
    productId: { $in: allSampleProductIds },
    isPrimary: true,
  }).select("productId imageUrl").lean();

  const imageByProductId = {};
  primaryImages.forEach((img) => {
    imageByProductId[img.productId.toString()] = img.imageUrl;
  });

  const sampleImagesMap = {};
  productGroups.forEach((g) => {
    sampleImagesMap[g._id.toString()] = g.productIds
      .map((pid) => imageByProductId[pid.toString()])
      .filter(Boolean);
  });

  const vendorCards = vendors.map((v) => {
    const vid      = v._id.toString();
    const prodCount = countMap[vid] || 0;
    const addr = v.businessAddresses?.[0] || null;
    const speed = v.deliverySpeedScore ?? 5;
    let deliveryLabel;
    if (speed >= 9)      deliveryLabel = "⚡ Express";
    else if (speed >= 7) deliveryLabel = "🚀 Fast";
    else if (speed >= 5) deliveryLabel = "🚚 Standard";
    else                 deliveryLabel = "🐢 Slow";

    return {
      _id:                    v._id,
      shopName:               v.shopName,
      businessType:           v.businessType,
      vendorScore:            v.vendorScore         ?? 100,
      deliverySpeedScore:     speed,
      deliveryLabel,
      freeDeliveryDistanceKm: v.freeDeliveryDistanceKm ?? 0,
      deliveryChargePerKm:    v.deliveryChargePerKm    ?? 0,
      deliveryRadiusKm:       v.deliveryRadiusKm       ?? 10,
      totalOrders:            v.totalOrders            ?? 0,
      productCount:           prodCount,
      sampleImages:           sampleImagesMap[vid]     || [],
      city:  addr?.city  || null,
      area:  addr?.area  || null,
      state: addr?.state || null,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        vendors: vendorCards,
        pagination: {
          totalVendors,
          currentPage: page,
          totalPages: Math.ceil(totalVendors / limit),
          limit,
        },
      },
      "Vendors fetched — sorted by fastest delivery"
    )
  );
});

// ── GET /api/marketplace/vendors/:vendorId — Public vendor profile with address ──
export const getVendorPublicProfile = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(vendorId)) {
    throw new ApiError(400, "Invalid vendor ID");
  }

  const vendor = await Vendor.findOne({ _id: vendorId, isActive: true })
    .select("shopName businessType deliveryRadiusKm vendorScore totalOrders businessAddresses shopLocation")
    .populate({
      path: "businessAddresses",
      select: "area city state pincode buildingNameOrNumber landmark",
    })
    .lean();

  if (!vendor) throw new ApiError(404, "Vendor not found");

  // Product count
  const productCount = await Product.countDocuments({
    vendorId: vendor._id,
    approvalStatus: "APPROVED",
    isActive: true,
  });

  const primaryAddress = vendor.businessAddresses?.[0] || null;

  return res.status(200).json(
    new ApiResponse(200, {
      _id: vendor._id,
      shopName: vendor.shopName,
      businessType: vendor.businessType,
      vendorScore: vendor.vendorScore,
      totalOrders: vendor.totalOrders,
      productCount,
      address: primaryAddress
        ? {
            line1: primaryAddress.buildingNameOrNumber,
            area: primaryAddress.area,
            city: primaryAddress.city,
            state: primaryAddress.state,
            pincode: primaryAddress.pincode,
            landmark: primaryAddress.landmark || null,
          }
        : null,
    }, "Vendor profile fetched")
  );
});
// ── GET /api/marketplace/search/vendors?q=...&page=&limit= ──────────────────
// Returns vendors who sell products matching the search query.
// Sort order: isFastestDelivery DESC → deliverySpeedScore DESC → vendorScore DESC
export const searchVendorsByProduct = asyncHandler(async (req, res) => {
  let { q, page = 1, limit = 20 } = req.query;

  if (!q || q.trim().length < 2) {
    throw new ApiError(400, "Search query must be at least 2 characters");
  }

  q = q.trim();
  page  = parseInt(page)  || 1;
  limit = parseInt(limit) || 20;

  // Step 1: Find matching category IDs by name
  const categoryRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const matchedCats = await Category.find({ name: { $regex: categoryRegex }, isActive: true })
    .select("_id").lean();
  const catIds = matchedCats.map((c) => c._id);

  // Step 2: Find products matching title or category
  const titleRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const productFilter = {
    approvalStatus: "APPROVED",
    isActive: true,
    stock: { $gt: 0 },
    $or: [
      { title: { $regex: titleRegex } },
      ...(catIds.length ? [{ categoryId: { $in: catIds } }] : []),
    ],
  };

  // Get distinct vendorIds that have matching products
  const matchingVendorIds = await Product.distinct("vendorId", productFilter);

  if (!matchingVendorIds.length) {
    return res.status(200).json(new ApiResponse(200, {
      vendors: [],
      pagination: { totalVendors: 0, currentPage: page, totalPages: 0, limit },
    }, "No vendors found for this search"));
  }

  // Step 3: Fetch those vendors sorted by fastest delivery
  const totalVendors = await Vendor.countDocuments({
    _id: { $in: matchingVendorIds },
    isActive: true,
  });

  const vendors = await Vendor.find({
    _id: { $in: matchingVendorIds },
    isActive: true,
  })
    // isFastestDelivery=true first, then by speed score, then overall score
    .sort({ isFastestDelivery: -1, deliverySpeedScore: -1, vendorScore: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate({ path: "businessAddresses", select: "city area state" })
    .lean();

  const vendorIds = vendors.map((v) => v._id);

  // Step 4: Product count + sample images per vendor (only matching products)
  const [productCounts, productGroups] = await Promise.all([
    Product.aggregate([
      { $match: { ...productFilter, vendorId: { $in: vendorIds } } },
      { $group: { _id: "$vendorId", count: { $sum: 1 }, minPrice: { $min: "$price" }, maxPrice: { $max: "$price" } } },
    ]),
    Product.aggregate([
      { $match: { ...productFilter, vendorId: { $in: vendorIds } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$vendorId", productIds: { $push: "$_id" } } },
      { $project: { productIds: { $slice: ["$productIds", 4] } } },
    ]),
  ]);

  const countMap = {};
  const priceMap = {};
  productCounts.forEach((c) => {
    countMap[c._id.toString()] = c.count;
    priceMap[c._id.toString()] = { min: c.minPrice, max: c.maxPrice };
  });

  const allSampleIds = productGroups.flatMap((g) => g.productIds);
  const primaryImages = await ProductImage.find({
    productId: { $in: allSampleIds },
    isPrimary: true,
  }).select("productId imageUrl").lean();

  const imageByProductId = {};
  primaryImages.forEach((img) => { imageByProductId[img.productId.toString()] = img.imageUrl; });

  const sampleImagesMap = {};
  productGroups.forEach((g) => {
    sampleImagesMap[g._id.toString()] = g.productIds
      .map((pid) => imageByProductId[pid.toString()])
      .filter(Boolean);
  });

  // Step 5: Assemble vendor cards
  const vendorCards = vendors.map((v) => {
    const vid   = v._id.toString();
    const speed = v.deliverySpeedScore ?? 5;
    let deliveryLabel;
    if (v.isFastestDelivery)   deliveryLabel = "⚡ Fastest Delivery";
    else if (speed >= 9)        deliveryLabel = "🚀 Express";
    else if (speed >= 7)        deliveryLabel = "🚀 Fast";
    else if (speed >= 5)        deliveryLabel = "🚚 Standard";
    else                        deliveryLabel = "🐢 Slow";

    const addr = v.businessAddresses?.[0] || null;
    const prices = priceMap[vid];

    return {
      _id:                    v._id,
      shopName:               v.shopName,
      businessType:           v.businessType,
      vendorScore:            v.vendorScore            ?? 100,
      deliverySpeedScore:     speed,
      isFastestDelivery:      v.isFastestDelivery      ?? false,
      deliveryLabel,
      freeDeliveryDistanceKm: v.freeDeliveryDistanceKm ?? 0,
      deliveryChargePerKm:    v.deliveryChargePerKm    ?? 0,
      deliveryRadiusKm:       v.deliveryRadiusKm       ?? 10,
      totalOrders:            v.totalOrders            ?? 0,
      matchingProductCount:   countMap[vid]            || 0,
      priceRange:             prices ? { min: prices.min, max: prices.max } : null,
      sampleImages:           sampleImagesMap[vid]     || [],
      city:  addr?.city  || null,
      area:  addr?.area  || null,
    };
  });

  return res.status(200).json(new ApiResponse(200, {
    vendors: vendorCards,
    pagination: {
      totalVendors,
      currentPage: page,
      totalPages: Math.ceil(totalVendors / limit),
      limit,
    },
  }, "Vendors selling this product — sorted by fastest delivery"));
});

// ── GET /api/marketplace/vendors/eta-ranked ──────────────────────────────────
// Returns vendors for a specific product, filtered to those:
//   • with product in stock
//   • currently open (isOpen = true)
// Then enriches each result with Haversine distance, ETA, delivery tag, and
// an isFastest flag on the top-ranked vendor.
// Sorted ascending by ETA (fastest first).
//
// Query params:
//   productId  (required) — the product being viewed
//   lat        (required) — buyer latitude
//   lng        (required) — buyer longitude
//
// Response shape per vendor:
//   { vendorId, name, distance, eta, tag, isFastest }
// ─────────────────────────────────────────────────────────────────────────────
export const getETARankedVendors = asyncHandler(async (req, res) => {
  const { productId, lat, lng } = req.query;

  // ── Validate inputs ────────────────────────────────────────────────────────
  if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
    throw new ApiError(400, "Valid productId is required");
  }

  const buyerLat = parseFloat(lat);
  const buyerLng = parseFloat(lng);

  if (isNaN(buyerLat) || isNaN(buyerLng)) {
    throw new ApiError(400, "Valid buyer coordinates (lat, lng) are required");
  }

  // ── Step 1: Find the product ───────────────────────────────────────────────
  const product = await Product.findOne({
    _id: productId,
    isActive: true,
    approvalStatus: "APPROVED",
  })
    .select("title vendorId stock")
    .lean();

  if (!product) {
    throw new ApiError(404, "Product not found or unavailable");
  }

  // ── Step 2: Find all approved, active products with the same title/listing
  // across all vendors (multi-vendor same product), or just this vendor's entry
  // Strategy: find ALL vendors selling this exact product (same _id or same slug)
  // For a single-product multi-vendor model, use the product's vendorId directly.
  // We query all in-stock, open vendors who carry this product.
  const matchingProducts = await Product.find({
    title: product.title,          // same product name across vendors
    isActive: true,
    approvalStatus: "APPROVED",
    stock: { $gt: 0 },            // only in-stock
  })
    .select("vendorId stock")
    .lean();

  if (!matchingProducts.length) {
    return res.status(200).json(
      new ApiResponse(200, [], "No vendors currently have this product in stock")
    );
  }

  const vendorIdSet = [...new Set(matchingProducts.map((p) => p.vendorId.toString()))];

  // ── Step 3: Fetch vendors — must be active AND open ───────────────────────
  const vendors = await Vendor.find({
    _id: { $in: vendorIdSet },
    isActive: true,
    isOpen: true,
  })
    .select("shopName shopLocation deliverySpeed isOpen")
    .lean();

  if (!vendors.length) {
    return res.status(200).json(
      new ApiResponse(200, [], "No vendors are currently open for this product")
    );
  }

  // ── Step 4: Compute distance + ETA for each vendor ────────────────────────
  const enriched = vendors
    .filter((v) => v.shopLocation?.lat != null && v.shopLocation?.lng != null)
    .map((vendor) => {
      const distanceKm = getDistance(
        buyerLat,
        buyerLng,
        vendor.shopLocation.lat,
        vendor.shopLocation.lng
      );

      const eta = calculateETA(distanceKm, vendor.deliverySpeed);
      const tag = getDeliveryTag(eta);

      return {
        vendorId:  vendor._id,
        name:      vendor.shopName,
        distance:  distanceKm,   // km, 2 decimal places
        eta,                     // minutes, ceil
        tag,                     // "Express" | "Fast" | "Standard"
        isFastest: false,        // set below after sort
      };
    });

  if (!enriched.length) {
    return res.status(200).json(
      new ApiResponse(
        200,
        [],
        "Vendor locations are not set up yet — ETA ranking unavailable"
      )
    );
  }

  // ── Step 5: Sort by ETA ascending (fastest first) ─────────────────────────
  enriched.sort((a, b) => a.eta - b.eta);

  // ── Step 6: Tag the fastest vendor ────────────────────────────────────────
  enriched[0].isFastest = true;

  return res.status(200).json(
    new ApiResponse(200, enriched, "Vendors ranked by ETA successfully")
  );
});
