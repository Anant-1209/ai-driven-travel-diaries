import mongoose from 'mongoose';

const inquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    role: { type: String, required: true, trim: true, maxlength: 60, default: 'creator' },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    deliveredViaResend: { type: Boolean, default: false },
    status: { type: String, enum: ['new', 'reviewed', 'replied'], default: 'new' },
  },
  { timestamps: true }
);

const Inquiry = mongoose.model('Inquiry', inquirySchema);

export default Inquiry;
