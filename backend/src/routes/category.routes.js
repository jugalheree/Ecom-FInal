
import { Router } from "express";
import {
  createCategory, getAllCategories,
  getCategoryAttributes, createCategoryAttribute,
  updateCategoryAttribute, suggestCategory,
  getCategoryAIParameters,
} from "../controllers/category.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

const router = Router();

router.route("/").get(getAllCategories);
router.route("/suggest").get(suggestCategory);
router.route("/create-category").post(verifyJWT, authorizeRoles("ADMIN"), createCategory);
router.route("/:categoryId/attributes").post(verifyJWT, authorizeRoles("ADMIN"), createCategoryAttribute);
router.route("/attributes/:attributeId").patch(verifyJWT, authorizeRoles("ADMIN"), updateCategoryAttribute);
router.route("/:categoryId/attributes").get(getCategoryAttributes);
router.route("/:categoryId/ai-parameters").get(getCategoryAIParameters);

export default router;