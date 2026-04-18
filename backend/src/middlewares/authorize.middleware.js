import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const authorizeRoles = (...allowedRoles) =>
  asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw new ApiError(401, "Unauthorized request");
    }

    const userRoleUpper = (req.user.role || "").toUpperCase();
    const allowedUpper  = allowedRoles.map((r) => r.toUpperCase());

    if (!allowedUpper.includes(userRoleUpper)) {
      throw new ApiError(
        403,
        `Access denied for role: ${req.user.role}`
      );
    }

    next();
  });
