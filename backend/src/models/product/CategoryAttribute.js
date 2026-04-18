import mongoose, { Schema } from 'mongoose';

const categoryAttributeSchema = new Schema(
    {
        categoryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            required: true,
        },

        code: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },

        label: {
            type: String,
            required: true,
        },

        dataType: {
            type: String,
            enum: ["string", "number", "boolean", "enum"],
            required: true,
        },

        options: {
            type: [String], // for enum type
            default: [],
        },

        unit: {
            type: String,  // e.g., GB, kg, cm, etc.
        },

        required: {
            type: Boolean,
            default: false,
        },

        isFilterable: {
            type: Boolean,
            default: false,
        },

        isComparable: {
            type: Boolean,
            default: false,
        },

        // ── AI Parameter fields (optional — only if isAIParameter = true) ──────
        // Admin marks an attribute as an AI scoring parameter.
        // These are OPTIONAL — admin does not have to mark every attribute.
        isAIParameter: {
            type: Boolean,
            default: false,
        },

        // How strongly this parameter influences the AI score (1–10)
        aiIntensity: {
            type: Number,
            default: 5,
            min: 1,
            max: 10,
        },

        // The benchmark/limit value for this parameter (vendor value is compared to this)
        aiLimitValue: {
            type: Number,
            default: null,
        },

        // Whether higher values are good (positive) or bad (negative) for rating
        aiInfluence: {
            type: String,
            enum: ['positive', 'negative'],
            default: 'positive',
        },

        // Legacy field — kept for backward compat but replaced by isAIParameter + aiIntensity
        aiWeight: {
            type: Number,
            default: 0,
        },

        isActive: {
            type: Boolean,
            default: true,
        },
    },

    { timestamps: true }
);

categoryAttributeSchema.index({ categoryId: 1, code: 1 }, { unique: true });
categoryAttributeSchema.index({ categoryId: 1, isAIParameter: 1 });

export const CategoryAttribute = mongoose.model('CategoryAttribute', categoryAttributeSchema);