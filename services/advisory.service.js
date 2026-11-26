import Advisory, { ADVISORY_LIFETIME_DAYS } from '../models/advisory.model.js';
import Post from '../models/post.model.js';
import { errorHandler } from '../utils/error.js';
import { checkToxicityService } from './ai.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NEW_PER_DAY = 5;
// Hidden once this many travelers say it's no longer true and they outnumber confirmations.
const DISPUTES_TO_HIDE = 3;

const expiryFrom = (category, from = new Date()) => new Date(from.getTime() + ADVISORY_LIFETIME_DAYS[category] * DAY_MS);

const toView = (advisory, viewerId) => ({
  _id: advisory._id,
  placeSlug: advisory.placeSlug,
  category: advisory.category,
  message: advisory.message,
  author: advisory.createdBy?.username ?? null,
  confirmations: advisory.confirmedBy.length,
  disputes: advisory.disputedBy.length,
  confirmedByMe: Boolean(viewerId && advisory.confirmedBy.some((id) => String(id) === viewerId)),
  disputedByMe: Boolean(viewerId && advisory.disputedBy.some((id) => String(id) === viewerId)),
  verifiedByAdmin: advisory.verifiedByAdmin,
  lastConfirmedAt: advisory.lastConfirmedAt,
  expiresAt: advisory.expiresAt,
  createdAt: advisory.createdAt,
});

export const listAdvisoriesService = async (placeSlug, viewer) => {
  const advisories = await Advisory.find({ placeSlug, status: 'active', expiresAt: { $gt: new Date() } })
    .sort({ verifiedByAdmin: -1, lastConfirmedAt: -1 })
    .limit(20)
    .populate('createdBy', 'username')
    .lean();
  return advisories.map((a) => toView(a, viewer?.id));
};

export const createAdvisoryService = async (user, { placeSlug, category, message }) => {
  if (!(await Post.exists({ slug: placeSlug }))) throw errorHandler(400, 'Unknown destination');
  const recent = await Advisory.countDocuments({ createdBy: user.id, createdAt: { $gt: new Date(Date.now() - DAY_MS) } });
  if (recent >= MAX_NEW_PER_DAY) throw errorHandler(429, 'You have posted many alerts today. Please try again tomorrow.');
  if ((await checkToxicityService(message)) === 'TOXIC') {
    throw errorHandler(400, 'Your alert was flagged as inappropriate. Please rephrase it.');
  }
  const now = new Date();
  const advisory = await Advisory.create({
    placeSlug,
    category,
    message,
    createdBy: user.id,
    confirmedBy: [user.id],
    lastConfirmedAt: now,
    expiresAt: expiryFrom(category, now),
    verifiedByAdmin: Boolean(user.isAdmin),
  });
  await advisory.populate('createdBy', 'username');
  return toView(advisory.toObject(), user.id);
};

const findActive = async (id) => {
  const advisory = await Advisory.findOne({ _id: id, status: 'active' }).select('category').lean();
  if (!advisory) throw errorHandler(404, 'Alert not found');
  return advisory;
};

// "Still true" refreshes the alert's freshness and pushes its expiry forward.
export const confirmAdvisoryService = async (id, user) => {
  const { category } = await findActive(id);
  const now = new Date();
  const updated = await Advisory.findOneAndUpdate(
    { _id: id, status: 'active' },
    {
      $addToSet: { confirmedBy: user.id },
      $pull: { disputedBy: user.id },
      $set: { lastConfirmedAt: now, expiresAt: expiryFrom(category, now) },
    },
    { new: true }
  )
    .populate('createdBy', 'username')
    .lean();
  return toView(updated, user.id);
};

export const disputeAdvisoryService = async (id, user) => {
  await findActive(id);
  let updated = await Advisory.findOneAndUpdate(
    { _id: id, status: 'active' },
    { $addToSet: { disputedBy: user.id }, $pull: { confirmedBy: user.id } },
    { new: true }
  )
    .populate('createdBy', 'username')
    .lean();
  if (
    !updated.verifiedByAdmin &&
    updated.disputedBy.length >= DISPUTES_TO_HIDE &&
    updated.disputedBy.length > updated.confirmedBy.length
  ) {
    updated = await Advisory.findByIdAndUpdate(id, { $set: { status: 'hidden' } }, { new: true })
      .populate('createdBy', 'username')
      .lean();
  }
  return { ...toView(updated, user.id), hidden: updated.status === 'hidden' };
};

export const verifyAdvisoryService = async (id) => {
  const advisory = await Advisory.findById(id);
  if (!advisory) throw errorHandler(404, 'Alert not found');
  const now = new Date();
  advisory.set({ verifiedByAdmin: true, status: 'active', lastConfirmedAt: now, expiresAt: expiryFrom(advisory.category, now) });
  await advisory.save();
  return { verifiedByAdmin: true, expiresAt: advisory.expiresAt };
};

export const deleteAdvisoryService = async (id, user) => {
  const advisory = await Advisory.findById(id);
  if (!advisory) throw errorHandler(404, 'Alert not found');
  if (String(advisory.createdBy) !== user.id && !user.isAdmin) {
    throw errorHandler(403, 'You can only delete your own alerts');
  }
  await advisory.deleteOne();
};
