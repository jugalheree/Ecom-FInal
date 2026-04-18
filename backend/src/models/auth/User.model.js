import mongoose, { Schema } from "mongoose";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';


const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      unique: true,
      sparse: true,
    },

    phone: {
      type: String,
      unique: true,
      sparse: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["BUYER", "VENDOR", "EMPLOYEE", "ADMIN"],
      default: "BUYER",
      required: true,
    },

    isB2B: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isPhoneVerified: {
      type: Boolean,
      default: false,
    },

    isBlocked: {
      type: Boolean,
      default: false,
    },

    lastLoginAt: Date,

    refreshToken: {
        type: String
    },

    passwordResetToken: {
      type: String,
    },

    passwordResetExpiry: {
      type: Date,
    },

    // ── Email OTP Verification ──────────────────────────────────────────
    emailOTP: {
      type: String,
    },

    emailOTPExpiry: {
      type: Date,
    },

    // ── Phone OTP Verification ──────────────────────────────────────────
    phoneOTP: {
      type: String,
    },

    phoneOTPExpiry: {
      type: Date,
    },

    // Buyer trust score (0-100) — computed from return behaviour
    buyerScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },

  },
  { timestamps: true }
);


// password hashing middleware
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return ;
    this.password = await bcrypt.hash(this.password, 10);
});

userSchema.pre("validate", function () {
  if (!this.email && !this.phone) {
    throw new Error("Either email or phone is required");
  }
});


userSchema.methods.isPasswordCorrect = async function (password) {
    return await bcrypt.compare(password, this.password);
};


userSchema.methods.generateAccessToken = function () {
    return jwt.sign({
        _id: this._id,
        email: this.email,
        role: this.role
    }, process.env.ACCESS_TOKEN_SECRET, {
        expiresIn: process.env.ACCESS_TOKEN_EXPIRY || '15m',  // FIX: was ACCESS_TOKEN_EXPIRY (matched wrong key)
    });
};

userSchema.methods.generateRefreshToken = function () {
    return jwt.sign({ _id: this._id }, process.env.REFRESH_TOKEN_SECRET, {
        expiresIn: process.env.REFRESH_TOKEN_EXPIRY || '7d',
    });
};

export const User = mongoose.model("User", userSchema);