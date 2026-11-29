import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
      unique: true,
    },
    image: {
      type: String,
      default:
        'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&q=80&w=1200',
    },
    images: {
      type: [String],
      default: [],
    },
    videoUrl: {
      type: String,
      default: null,
    },
    category: {
      type: String,
      default: 'uncategorized',
    },
    region: {
      type: String,
      default: null,
    },
    source: {
      type: String,
      enum: ['curated', 'ai'],
      default: 'curated',
    },
    slug: {
      type: String,
      required: true,
      unique: true,
    },
    state: {
      type: String,
      default: 'India',
    },
    coordinates: {
      lat: { type: Number, default: 20.5937 },
      lng: { type: Number, default: 78.9629 },
    },
    bestSeason: {
      type: String,
      default: 'October to March',
    },
    nearestHubs: {
      airport: { type: String, default: 'Nearest major domestic airport' },
      railway: { type: String, default: 'Nearest Indian Railways (IRCTC) junction' },
      highway: { type: String, default: 'National Highway network' },
    },
    budgetINR: {
      backpacker: { type: Number, default: 1500 },
      moderate: { type: Number, default: 4500 },
      luxury: { type: Number, default: 12000 },
    },
    permits: {
      type: String,
      default: 'No special permit required for Indian citizens.',
    },
    highlights: {
      type: [String],
      default: [],
    },
    waypoints: [
      {
        name: { type: String, required: true },
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
        day: { type: Number, default: 1 },
        description: { type: String, default: '' },
        distanceKm: { type: Number, default: 0 },
        transport: { type: String, default: 'Road' },
        image: { type: String, default: '' },
        timing: { type: String, default: '' },
        entryFee: { type: String, default: '' },
        tip: { type: String, default: '' },
      },
    ],
    isVerified: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// High-performance compound indexes for MongoDB Atlas Free Tier (M0) resilience
postSchema.index({ category: 1, updatedAt: -1 });
postSchema.index({ region: 1, updatedAt: -1 });
postSchema.index({ updatedAt: -1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ state: 1 });
postSchema.index({ isVerified: 1 });
postSchema.index({ source: 1 });

const Post = mongoose.model('Post', postSchema);

export default Post;
