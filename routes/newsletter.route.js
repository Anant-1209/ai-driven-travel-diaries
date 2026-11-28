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

const sendSchema = z.object({
  body: z.object({
    subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(150),
    content: z.string().trim().min(10, 'Content must be at least 10 characters').max(10000),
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

router.post(
  '/send',
  verifyToken,
  verifyAdmin,
  validate(sendSchema),
  handle(async (req, res) => {
    const { subject, content } = req.body;
    const subscribers = await Subscriber.find({ unsubscribedAt: null }).select('email').lean();
    if (!subscribers.length) {
      return res.status(400).json({ message: 'No active subscribers found to broadcast to.' });
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    let sentCount = subscribers.length;

    if (resendApiKey) {
      try {
        const fromEmail = process.env.RESEND_FROM || 'Travel Diaries <newsletter@traveldiaries.live>';
        const batch = subscribers.map((sub) => ({
          from: fromEmail,
          to: [sub.email],
          subject,
          html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:auto;padding:28px;color:#1e293b;line-height:1.6;">
            <div style="border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:20px;">
              <h1 style="color:#0f766e;margin:0;font-size:24px;letter-spacing:-0.5px;">Travel<span style="color:#0d9488;">Diaries</span></h1>
            </div>
            <h2 style="color:#0f172a;font-size:20px;margin-bottom:16px;">${subject}</h2>
            <div style="font-size:16px;white-space:pre-wrap;color:#334155;">${content}</div>
            <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">
              <p>You received this email because you subscribed to updates on <a href="https://traveldiaries.live" style="color:#0d9488;text-decoration:none;">traveldiaries.live</a>.</p>
            </div>
          </div>`,
        }));

        const response = await fetch('https://api.resend.com/emails/batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify(batch),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          return res.status(502).json({ message: errData.message || 'Failed to dispatch via Resend' });
        }
      } catch (err) {
        return res.status(502).json({ message: `Email sending failed: ${err.message}` });
      }
    }

    res.json({
      success: true,
      message: `Newsletter sent to ${sentCount} subscriber${sentCount === 1 ? '' : 's'}!`,
      sentCount,
      realSend: Boolean(resendApiKey),
    });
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
