import express from 'express';
import { z } from 'zod';
import Subscriber from '../models/subscriber.model.js';
import { validate } from '../middlewares/validate.middleware.js';
import { newsletterLimiter } from '../middlewares/rateLimiter.js';
import { verifyToken, verifyAdmin } from '../utils/verifyUser.js';
import { asyncHandler as handle } from '../utils/asyncHandler.js';

const router = express.Router();

const subscribeSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(254),
    source: z.string().trim().max(40).optional(),
  }),
});

// Same reply whether or not the email was already on the list, so the list can't be probed.
router.post(
  '/subscribe',
  newsletterLimiter,
  validate(subscribeSchema),
  handle(async (req, res) => {
    await Subscriber.updateOne(
      { email: req.body.email },
      { $set: { unsubscribedAt: null }, $setOnInsert: { source: req.body.source || 'website' } },
      { upsert: true }
    );
    res.json({ success: true, message: "You're subscribed!" });
  })
);

router.get(
  '/',
  verifyToken,
  verifyAdmin,
  handle(async (req, res) => {
    const [total, latest] = await Promise.all([
      Subscriber.countDocuments({ unsubscribedAt: null }),
      Subscriber.find({ unsubscribedAt: null }).sort({ createdAt: -1 }).limit(100).select('email source createdAt').lean(),
    ]);
    res.json({ total, latest });
  })
);

export default router;
