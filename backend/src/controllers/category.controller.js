import { Category }          from "../models/product/Category.model.js";
import { asyncHandler }      from "../utils/asyncHandler.js";
import { ApiError }          from "../utils/ApiError.js";
import { ApiResponse }       from "../utils/ApiResponse.js";
import { CategoryAttribute } from "../models/product/CategoryAttribute.js";
import { suggestCategoryFromDB, autoDetectCategoryHint } from "../utils/categoryMatcher.js";

export const createCategory = asyncHandler(async (req, res) => {
  const { name, description, parentCategory = null, isLeaf = false } = req.body;
  if (!name) throw new ApiError(400, "Category name is required");

  const sanitizedParent = (!parentCategory || parentCategory === "") ? null : parentCategory;
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  const existing = await Category.findOne({ slug });
  if (existing) throw new ApiError(409, "Category already exists");

  let level = 0;
  if (sanitizedParent) {
    const parent = await Category.findById(sanitizedParent);
    if (!parent) throw new ApiError(404, "Parent category not found");
    level = parent.level + 1;
  }

  const category = await Category.create({ name, slug, parentCategory: sanitizedParent, description, level, isLeaf });
  return res.status(201).json(new ApiResponse(201, category, "Category created successfully"));
});

export const getAllCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).lean();
  return res.status(200).json(new ApiResponse(200, categories, "Categories fetched successfully"));
});

// ── Attribute creation (admin) ──────────────────────────────────────────────
export const createCategoryAttribute = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;
  if (!categoryId) throw new ApiError(400, "Category ID is required");

  const {
    code, label, dataType,
    options = [], unit,
    required = false, isFilterable = false, isComparable = false,
    // AI parameter fields (all optional)
    isAIParameter = false,
    aiIntensity   = 5,
    aiLimitValue  = null,
    aiInfluence   = "positive",
  } = req.body;

  if (!code || !label || !dataType) throw new ApiError(400, "Code, label and data type are required");
  if (!["string","number","boolean","enum"].includes(dataType)) throw new ApiError(400, "Invalid data type");
  if (dataType === "enum" && options.length === 0) throw new ApiError(400, "Options are required for enum data type");

  // Validate AI parameter fields when enabled
  if (isAIParameter) {
    if (dataType !== "number") throw new ApiError(400, "AI parameters must have a numeric data type");
    if (!aiLimitValue || Number(aiLimitValue) <= 0) throw new ApiError(400, "AI parameters require a positive limit value");
  }

  const category = await Category.findById(categoryId);
  if (!category) throw new ApiError(404, "Category not found");
  if (!category.isLeaf) throw new ApiError(400, "Attributes can only be added to leaf categories");

  const existingAttribute = await CategoryAttribute.findOne({ categoryId, code });
  if (existingAttribute) throw new ApiError(409, "Attribute code already exists for this category");

  const attribute = await CategoryAttribute.create({
    categoryId, code: code.toLowerCase().replace(/\s+/g,"_"),
    label, dataType, options, unit,
    required, isFilterable, isComparable,
    isAIParameter,
    aiIntensity:  isAIParameter ? Number(aiIntensity) : 5,
    aiLimitValue: isAIParameter ? Number(aiLimitValue) : null,
    aiInfluence:  isAIParameter ? aiInfluence : "positive",
  });

  return res.status(201).json(new ApiResponse(201, attribute, "Category attribute created successfully"));
});

// ── Update attribute (admin can toggle isAIParameter) ──────────────────────
export const updateCategoryAttribute = asyncHandler(async (req, res) => {
  const { attributeId } = req.params;

  const {
    label, unit, required, isFilterable, isComparable,
    isAIParameter, aiIntensity, aiLimitValue, aiInfluence,
    isActive,
  } = req.body;

  const attribute = await CategoryAttribute.findById(attributeId);
  if (!attribute) throw new ApiError(404, "Attribute not found");

  if (label !== undefined)        attribute.label        = label;
  if (unit !== undefined)         attribute.unit         = unit;
  if (required !== undefined)     attribute.required     = required;
  if (isFilterable !== undefined) attribute.isFilterable = isFilterable;
  if (isComparable !== undefined) attribute.isComparable = isComparable;
  if (isActive !== undefined)     attribute.isActive     = isActive;

  if (isAIParameter !== undefined) {
    attribute.isAIParameter = isAIParameter;
    if (isAIParameter) {
      if (attribute.dataType !== "number") throw new ApiError(400, "AI parameters must be numeric");
      if (aiLimitValue !== undefined) attribute.aiLimitValue = Number(aiLimitValue);
      if (aiIntensity !== undefined)  attribute.aiIntensity  = Number(aiIntensity);
      if (aiInfluence !== undefined)  attribute.aiInfluence  = aiInfluence;
    } else {
      attribute.aiLimitValue = null;
    }
  } else {
    if (aiIntensity !== undefined && attribute.isAIParameter)  attribute.aiIntensity  = Number(aiIntensity);
    if (aiLimitValue !== undefined && attribute.isAIParameter) attribute.aiLimitValue = Number(aiLimitValue);
    if (aiInfluence !== undefined && attribute.isAIParameter)  attribute.aiInfluence  = aiInfluence;
  }

  await attribute.save();
  return res.status(200).json(new ApiResponse(200, attribute, "Attribute updated successfully"));
});

export const getCategoryAttributes = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;
  if (!categoryId) throw new ApiError(400, "Category ID is required");

  const attributes = await CategoryAttribute.find({ categoryId, isActive: true }).sort({ createdAt: -1 });
  return res.status(200).json(new ApiResponse(200, attributes, "Category attributes fetched successfully"));
});

// GET /api/categories/suggest?q=...
export const suggestCategory = asyncHandler(async (req, res) => {
  const { q, title, description } = req.query;
  if (!q && !title) throw new ApiError(400, "Query parameter 'q' or 'title' required");

  const results = {};
  if (q) {
    const match = await suggestCategoryFromDB(q);
    if (match) {
      results.dbMatch = {
        categoryId: match.category?._id, categoryName: match.category?.name,
        confidence: match.confidence, correction: match.correction, isLeaf: match.category?.isLeaf,
      };
    }
  }
  if (title) {
    results.autoHint = autoDetectCategoryHint(title, description || "");
  }
  return res.status(200).json(new ApiResponse(200, results, "Category suggestion"));
});

// ── GET AI parameters for a category ────────────────────────────────────────
// GET /api/categories/:categoryId/ai-parameters
export const getCategoryAIParameters = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;
  if (!categoryId) throw new ApiError(400, "Category ID is required");

  const aiParams = await CategoryAttribute.find({
    categoryId, isAIParameter: true, isActive: true,
  }).select("code label aiLimitValue aiIntensity aiInfluence unit dataType").lean();

  return res.status(200).json(new ApiResponse(200, aiParams, "AI parameters fetched successfully"));
});