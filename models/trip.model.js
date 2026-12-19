import mongoose from 'mongoose';

export const DEFAULT_CHECKLIST = [
  'ID proof (Aadhaar / passport) for every traveler',
  'Tickets and hotel bookings saved offline',
  'Offline maps downloaded for the area',
  'Basic medicines and first-aid kit',
  'Power bank and charging cables',
  'Some cash for places without UPI or ATMs',
  'Weather and road status checked the day before',
  'Trip plan shared with family',
];

export const TRAVELER_TYPES = ['solo', 'couple', 'friends', 'family_kids', 'family_elders'];
export const PACES = ['relaxed', 'balanced', 'packed'];

const EXTRA_CHECKLIST = {
  family_elders: [
    'Regular medicines for elders (extra week) and prescriptions',
    'Nearest hospital noted for each stop',
    'Ask hotels for ground-floor rooms / lift access',
  ],
  family_kids: ['Snacks, water bottles and motion-sickness tablets', 'Kids ID proof / birth certificate copy'],
  solo: ['Share live location with someone at home', 'Emergency contacts saved offline'],
  friends: ['Shared expense tracker set up', 'Group contact list with emergency numbers'],
};

export const checklistFor = (travelers) =>
  [...DEFAULT_CHECKLIST, ...(EXTRA_CHECKLIST[travelers] || [])].map((text) => ({ text }));

// What travelers actually paid; keys are stable, labels live in the UI and insights response.
export const PRICE_ITEMS = {
  stay_night: 'Hotel / homestay per room per night',
  cab_day: 'Cab for a full day',
  local_taxi: 'Local taxi / auto ride',
  pony_ride: 'Pony ride',
  shikara_hour: 'Shikara / boat ride (1 hour)',
  guide_day: 'Local guide for a day',
  meal: 'Meal per person (local restaurant)',
  entry_ticket: 'Entry / activity ticket per person',
};

const priceReportSchema = new mongoose.Schema(
  {
    item: { type: String, enum: Object.keys(PRICE_ITEMS), required: true },
    amountINR: { type: Number, min: 1, max: 500000, required: true },
  },
  { _id: false }
);

export const EXPENSE_ITEMS = [...Object.keys(PRICE_ITEMS), 'other'];
export const MAX_MEMBERS = 12;
export const MAX_EXPENSES = 200;

const expenseSchema = new mongoose.Schema(
  {
    item: { type: String, enum: EXPENSE_ITEMS, required: true },
    label: { type: String, maxlength: 80, default: '' },
    amountINR: { type: Number, min: 1, max: 1000000, required: true },
    paidBy: { type: String, required: true, maxlength: 30 },
    splitAmong: { type: [String], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const checklistItemSchema = new mongoose.Schema({
  text: { type: String, required: true, maxlength: 120 },
  done: { type: Boolean, default: false },
});

const tourStopSchema = new mongoose.Schema(
  {
    placeId: { type: String, required: true, maxlength: 120 },
    name: { type: String, required: true, maxlength: 120 },
    address: { type: String, default: '', maxlength: 240 },
    type: { type: String, default: '', maxlength: 80 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lon: { type: Number, required: true, min: -180, max: 180 },
    description: { type: String, default: null, maxlength: 1200 },
    sourceUrl: { type: String, default: null, maxlength: 500 },
    descriptionSource: { type: String, default: null, maxlength: 40 },
    imageUrl: { type: String, default: null, maxlength: 1000 },
    imageSourceUrl: { type: String, default: null, maxlength: 1000 },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    shareId: { type: String, required: true, unique: true },
    title: { type: String, required: true, maxlength: 120 },
    destination: { type: String, required: true, maxlength: 100 },
    placeSlug: { type: String, default: null, index: true },
    days: { type: Number, required: true, min: 1, max: 14 },
    budget: { type: String, required: true, enum: ['Budget', 'Moderate', 'Luxury'] },
    travelers: { type: String, enum: TRAVELER_TYPES, default: null },
    pace: { type: String, enum: PACES, default: null },
    itinerary: { type: String, required: true, maxlength: 30000 },
    isPublic: { type: Boolean, default: true },
    isTourPackage: { type: Boolean, default: false, index: true },
    stops: { type: [tourStopSchema], default: [] },
    routeDistanceKm: { type: Number, min: 0, max: 10000, default: null },
    routeDurationMinutes: { type: Number, min: 0, max: 100000, default: null },
    copiedFrom: { type: String, default: null },
    copies: { type: Number, default: 0 },
    startDate: { type: Date, default: null },
    status: { type: String, enum: ['planned', 'completed'], default: 'planned' },
    checklist: {
      type: [checklistItemSchema],
      default: () => DEFAULT_CHECKLIST.map((text) => ({ text })),
    },
    // Names of people sharing costs; they don't need an account.
    members: { type: [{ type: String, maxlength: 30 }], default: [] },
    expenses: { type: [expenseSchema], default: [] },
    feedback: {
      rating: { type: Number, min: 1, max: 5 },
      transportEasy: { type: Boolean },
      dailySpendINR: { type: Number, min: 0, max: 200000 },
      tip: { type: String, maxlength: 280 },
      prices: { type: [priceReportSchema], default: undefined },
      submittedAt: { type: Date },
    },
  },
  { timestamps: true }
);

tripSchema.index({ isTourPackage: 1, isPublic: 1, destination: 1 });

const Trip = mongoose.model('Trip', tripSchema);

export default Trip;
