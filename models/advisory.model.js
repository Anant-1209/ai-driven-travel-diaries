import mongoose from 'mongoose';

// How long an alert stays visible after the last "still true" confirmation.
export const ADVISORY_LIFETIME_DAYS = {
  road: 7,
  weather: 3,
  closure: 14,
  safety: 30,
  scam: 90,
  tip: 90,
  permit: 180,
  connectivity: 180,
};
export const ADVISORY_CATEGORIES = Object.keys(ADVISORY_LIFETIME_DAYS);

const advisorySchema = new mongoose.Schema(
  {
    placeSlug: { type: String, required: true, index: true },
    category: { type: String, enum: ADVISORY_CATEGORIES, required: true },
    message: { type: String, required: true, minlength: 10, maxlength: 280 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedBy: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    disputedBy: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    lastConfirmedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    verifiedByAdmin: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'hidden'], default: 'active' },
  },
  { timestamps: true }
);

advisorySchema.index({ placeSlug: 1, status: 1, expiresAt: -1 });

const Advisory = mongoose.model('Advisory', advisorySchema);

export default Advisory;
