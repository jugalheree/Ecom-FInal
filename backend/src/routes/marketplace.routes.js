import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import { getCategoryFilters, getCategoryTree, getMarketplaceProducts, getMarketplaceVendors, getProductDetails, getProductsByCategory, getSearchSuggestions, getSimilarProducts, searchProducts, getVendorPublicProfile, searchVendorsByProduct, getETARankedVendors } from "../controllers/marketplace.controller.js";

const router = Router();

// Get pending vendors (protected only for admins)
router.route("/categories/tree").get(getCategoryTree);
router.route("/categories/:categoryId/products").get(getProductsByCategory);
router.route("/categories/:categoryId/filters").get(getCategoryFilters);
router.route("/products/:productId/similar").get(getSimilarProducts);
router.route("/products/:productId").get(getProductDetails);
router.route("/search/products").get(searchProducts);
router.route("/search/vendors").get(searchVendorsByProduct);
router.route("/search/suggestions").get(getSearchSuggestions);
router.route("/products").get(getMarketplaceProducts);
// ── ETA-based vendor ranking (must be before /vendors/:vendorId) ──
router.route("/vendors/eta-ranked").get(getETARankedVendors);
router.route("/vendors/:vendorId").get(getVendorPublicProfile);
router.route("/vendors").get(getMarketplaceVendors);

export default router;