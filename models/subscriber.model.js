import mongoose from 'mongoose';

const subscriberSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, default: '', trim: true, maxlength: 100 },
    source: { type: String, default: 'website', maxlength: 40 },
    unsubscribedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Subscriber = mongoose.model('Subscriber', subscriberSchema);

export default Subscriber;
