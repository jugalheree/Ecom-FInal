import jwt from "jsonwebtoken";
import crypto from "crypto";
import { User } from "../models/auth/User.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { generateTokensForUser } from "../utils/token.js";
import { sendPasswordResetEmail, sendEmailOTP } from "../utils/email.js";

// ── Helper: generate 6-digit OTP ──────────────────────────────────────────
const generateOTP = () => String(Math.floor(100000 + Math.random() * 900000));

// ── Cookie options ────────────────────────────────────────────────────────
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
};

// ── Register ──────────────────────────────────────────────────────────────
export const registerUser = asyncHandler(async (req, res) => {
  const { name, email, phone, password, confirmPassword, role, isB2B } = req.body;

  if (!name || !password || !role) {
    throw new ApiError(400, "Name, password and role are required");
  }
  if (!email) {
    throw new ApiError(400, "Email is required");
  }
  if (!confirmPassword) {
    throw new ApiError(400, "Confirm password is required");
  }
  if (password !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  // Password strength validation
  if (password.length < 8) {
    throw new ApiError(400, "Password must be at least 8 characters long");
  }
  if (!/[A-Za-z]/.test(password)) {
    throw new ApiError(400, "Password must contain at least one letter");
  }
  if (!/[0-9]/.test(password)) {
    throw new ApiError(400, "Password must contain at least one number");
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check for existing user with the same email
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    const isVerified = existingUser.isEmailVerified;
    if (isVerified) {
      throw new ApiError(409, "An account with this email already exists. Please log in.");
    }

    // Unverified — overwrite pending record with fresh details + new OTP
    existingUser.name     = name;
    existingUser.password = password;
    existingUser.role     = role;
    existingUser.isB2B    = role === "BUYER" ? !!isB2B : false;
    if (phone) existingUser.phone = phone;

    const otp = generateOTP();
    existingUser.emailOTP       = crypto.createHash("sha256").update(otp).digest("hex");
    existingUser.emailOTPExpiry = new Date(Date.now() + 10 * 60 * 1000);
    existingUser.isEmailVerified = false;

    await existingUser.save();
    sendEmailOTP(normalizedEmail, name, otp).catch(() => {});

    const updatedUser = await User.findById(existingUser._id).select("-password -refreshToken -emailOTP -phoneOTP");

    return res.status(200).json(
      new ApiResponse(200, {
        user: updatedUser,
        requiresEmailVerification: true,
      }, "A new OTP has been sent to your email. Please verify to continue.")
    );
  }

  // ── New user — create account ──────────────────────────────────────────
  const otp      = generateOTP();
  const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

  const user = await User.create({
    name,
    email: normalizedEmail,
    phone: phone || undefined,
    password,
    role,
    isB2B: role === "BUYER" ? !!isB2B : false,
    isEmailVerified: false,
    isPhoneVerified: false,
    emailOTP: crypto.createHash("sha256").update(otp).digest("hex"),
    emailOTPExpiry: otpExpiry,
  });

  const createdUser = await User.findById(user._id).select("-password -refreshToken -emailOTP -phoneOTP");
  if (!createdUser) throw new ApiError(500, "User registration failed");

  sendEmailOTP(normalizedEmail, name, otp).catch(() => {});

  return res.status(201).json(
    new ApiResponse(201, {
      user: createdUser,
      requiresEmailVerification: true,
    }, "Account created! Please verify your email to continue.")
  );
});

// ── Login ─────────────────────────────────────────────────────────────────
export const loginUser = asyncHandler(async (req, res) => {
  const { email, phone, password } = req.body;

  if ((!email && !phone) || !password) {
    throw new ApiError(400, "Email/phone and password are required");
  }

  let user;
  if (email) {
    user = await User.findOne({ email: email.trim().toLowerCase() });
  } else {
    user = await User.findOne({ phone });
  }

  if (!user) throw new ApiError(401, "Invalid credentials");
  if (user.isBlocked) throw new ApiError(403, "Your account has been blocked");

  const isPasswordValid = await user.isPasswordCorrect(password);
  if (!isPasswordValid) throw new ApiError(401, "Invalid credentials");

  const { accessToken, refreshToken } = await generateTokensForUser(user._id);

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const loggedInUser = await User.findById(user._id).select("-password -refreshToken");

  return res
    .status(200)
    .cookie("accessToken",  accessToken,  cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(new ApiResponse(200, { user: loggedInUser, accessToken }, "Login successful"));
});

// ── Refresh Token ─────────────────────────────────────────────────────────
export const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!incomingRefreshToken) throw new ApiError(401, "Refresh token missing");

  let decoded;
  try {
    decoded = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw new ApiError(401, "Invalid refresh token");
  }

  const user = await User.findById(decoded._id);
  if (!user || user.refreshToken !== incomingRefreshToken) {
    throw new ApiError(401, "Refresh token expired or invalid");
  }

  const newAccessToken  = user.generateAccessToken();
  const newRefreshToken = user.generateRefreshToken();

  user.refreshToken = newRefreshToken;
  await user.save({ validateBeforeSave: false });

  return res
    .status(200)
    .cookie("accessToken",  newAccessToken,  cookieOptions)
    .cookie("refreshToken", newRefreshToken, cookieOptions)
    .json(new ApiResponse(200, { accessToken: newAccessToken }, "Access token refreshed"));
});

// ── Logout ────────────────────────────────────────────────────────────────
export const logoutUser = asyncHandler(async (req, res) => {
  if (req.user?._id) {
    await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
  }

  return res
    .status(200)
    .clearCookie("accessToken",  cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, null, "Logout successful"));
});

// ── Forgot Password ────────────────────────────────────────────────────────
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) throw new ApiError(400, "Email is required");

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    return res.status(200).json(new ApiResponse(200, null, "If that email exists, a reset link has been sent"));
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

  user.passwordResetToken = hashedToken;
  user.passwordResetExpiry = new Date(Date.now() + 15 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${process.env.FRONTEND_URL || "http://localhost:5173"}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
  await sendPasswordResetEmail(user.email, user.name, resetUrl);

  return res.status(200).json(new ApiResponse(200, null, "If that email exists, a reset link has been sent"));
});

// ── Reset Password ─────────────────────────────────────────────────────────
export const resetPassword = asyncHandler(async (req, res) => {
  const { email, token, newPassword } = req.body;
  if (!email || !token || !newPassword) throw new ApiError(400, "Email, token and newPassword are required");
  if (newPassword.length < 6) throw new ApiError(400, "Password must be at least 6 characters");

  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

  const user = await User.findOne({
    email: email.toLowerCase().trim(),
    passwordResetToken: hashedToken,
    passwordResetExpiry: { $gt: new Date() },
  });

  if (!user) throw new ApiError(400, "Invalid or expired reset token");

  user.password = newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpiry = undefined;
  user.refreshToken = undefined;
  await user.save();

  return res.status(200).json(new ApiResponse(200, null, "Password reset successful. Please log in."));
});

// ── Send / Resend Email OTP ────────────────────────────────────────────────
export const sendEmailVerificationOTP = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) throw new ApiError(400, "Email is required");

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user) throw new ApiError(404, "No account found with this email");
  if (user.isEmailVerified) throw new ApiError(400, "Email already verified");

  const otp = generateOTP();
  user.emailOTP = crypto.createHash("sha256").update(otp).digest("hex");
  user.emailOTPExpiry = new Date(Date.now() + 10 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  await sendEmailOTP(user.email, user.name, otp);

  return res.status(200).json(new ApiResponse(200, null, "OTP sent to your email"));
});

// ── Verify Email OTP ──────────────────────────────────────────────────────
export const verifyEmailOTP = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) throw new ApiError(400, "Email and OTP are required");

  const hashedOTP = crypto.createHash("sha256").update(otp.toString()).digest("hex");

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    emailOTP: hashedOTP,
    emailOTPExpiry: { $gt: new Date() },
  });

  if (!user) throw new ApiError(400, "Invalid or expired OTP");

  user.isEmailVerified = true;
  user.emailOTP = undefined;
  user.emailOTPExpiry = undefined;
  await user.save({ validateBeforeSave: false });

  const { accessToken, refreshToken } = await generateTokensForUser(user._id);
  const updatedUser = await User.findById(user._id).select("-password -refreshToken -emailOTP -phoneOTP");

  return res
    .status(200)
    .cookie("accessToken",  accessToken,  cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(new ApiResponse(200, { user: updatedUser, accessToken, refreshToken }, "Email verified successfully! Welcome to TradeSphere."));
});