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
    name: z.string().trim().max(100).optional(),
    source: z.string().trim().max(40).optional(),
  }),
});

const sendSchema = z.object({
  body: z.object({
    subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(150),
    content: z.string().trim().min(10, 'Content must be at least 10 characters').max(10000),
  }),
});

const sendIndividualSchema = z.object({
  body: z.object({
    recipientEmail: z.string().trim().toLowerCase().email('Valid recipient email required'),
    subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(150),
    content: z.string().trim().min(5, 'Content must be at least 5 characters').max(10000),
  }),
});

// Same reply whether or not the email was already on the list, so the list can't be probed.
router.post(
  '/subscribe',
  newsletterLimiter,
  validate(subscribeSchema),
  handle(async (req, res) => {
    const { email, name, source } = req.body;
    const existing = await Subscriber.findOne({ email });
    const isNew = !existing || existing.unsubscribedAt !== null;
    const displayName = (name || '').trim();

    await Subscriber.updateOne(
      { email },
      {
        $set: { unsubscribedAt: null, ...(displayName ? { name: displayName } : {}) },
        $setOnInsert: { source: source || 'website' },
      },
      { upsert: true }
    );

    // Send immediate personalized Welcome Aboard email via Resend
    const resendApiKey = process.env.RESEND_API_KEY;
    if (isNew && resendApiKey) {
      try {
        const fromEmail = process.env.RESEND_FROM || 'Travel Diaries <newsletter@traveldiaries.live>';
        const greetingName = displayName ? displayName : 'Explorer';
        const clientUrl = process.env.CLIENT_URL || 'https://traveldiaries.live';
        const unsubscribeUrl = `${clientUrl}/api/newsletter/unsubscribe?email=${encodeURIComponent(email)}`;

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject: `Welcome aboard, ${greetingName}! ✈️`,
            html: `
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:auto;padding:32px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;color:#1e293b;line-height:1.6;">
                <div style="border-bottom:2px solid #0d9488;padding-bottom:16px;margin-bottom:24px;">
                  <h1 style="color:#0f766e;margin:0;font-size:26px;letter-spacing:-0.5px;">Travel<span style="color:#0d9488;">Diaries</span></h1>
                  <span style="font-size:12px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:1px;">India's Authentic Travel Engine</span>
                </div>
                
                <h2 style="color:#0f172a;font-size:22px;margin-bottom:16px;">Welcome aboard, <span style="color:#0d9488;">${greetingName}</span>! 🎉</h2>
                
                <p style="font-size:15px;color:#334155;margin-bottom:16px;">
                  Thanks for joining Travel Diaries. We are thrilled to welcome you to our community of authentic explorers!
                </p>

                <div style="background:#f0fdfa;border:1px solid #ccfbf1;border-radius:12px;padding:20px;margin:24px 0;">
                  <h3 style="color:#0f766e;margin-top:0;margin-bottom:8px;font-size:16px;">✨ What you'll receive from us:</h3>
                  <ul style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.8;">
                    <li><strong>Zero-Fluff Travel Guides:</strong> Real itineraries, timings, and fair ticket prices.</li>
                    <li><strong>Hidden Gems:</strong> Secret waterfalls, uncrowded beaches, and historic forts.</li>
                    <li><strong>Transit & Route Insights:</strong> Direct trains, scenic highways, and real connectivity guides.</li>
                  </ul>
                </div>

                <p style="font-size:14px;color:#475569;margin-bottom:24px;">
                  Ready to plan your next journey? Explore our live interactive trip engine anytime at <a href="${clientUrl}" style="color:#0d9488;font-weight:bold;text-decoration:none;">traveldiaries.live</a>.
                </p>

                <div style="margin-top:36px;padding-top:20px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;line-height:1.6;">
                  <p style="margin:0 0 6px 0;">You received this email because you subscribed to updates on <a href="${clientUrl}" style="color:#0d9488;text-decoration:none;">traveldiaries.live</a>.</p>
                  <p style="margin:0;"><a href="${unsubscribeUrl}" style="color:#94a3b8;text-decoration:underline;">Click here to unsubscribe anytime</a></p>
                </div>
              </div>
            `,
          }),
        });
      } catch (err) {
        // Non-blocking welcome email delivery failure
      }
    }

    res.json({ success: true, message: "You're subscribed! Check your inbox for your welcome email." });
  })
);

// 1-Click Unsubscribe endpoint (supports GET for email links & POST for API forms)
router.all(
  '/unsubscribe',
  handle(async (req, res) => {
    const email = (req.body?.email || req.query?.email || '').trim().toLowerCase();
    if (email) {
      await Subscriber.updateOne({ email }, { $set: { unsubscribedAt: new Date() } });
    }

    if (req.accepts('html') && !req.xhr) {
      return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Unsubscribed • Travel Diaries</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #1e293b; padding: 40px; border-radius: 24px; max-width: 480px; text-align: center; border: 1px solid #334155; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); }
    h1 { color: #14b8a6; font-size: 24px; margin-bottom: 12px; }
    p { color: #94a3b8; font-size: 15px; line-height: 1.6; margin-bottom: 24px; }
    a { display: inline-block; background: #0d9488; color: white; padding: 12px 28px; border-radius: 12px; font-weight: bold; text-decoration: none; font-size: 14px; }
    a:hover { background: #0f766e; }
  </style>
</head>
<body>
  <div class="card">
    <h1>✓ You Have Been Unsubscribed</h1>
    <p>Your email ${email ? `<strong>${email}</strong>` : ''} has been successfully unsubscribed from the Travel Diaries newsletter. You will not receive broadcast updates from us anymore.</p>
    <a href="https://traveldiaries.live">Return to Travel Diaries</a>
  </div>
</body>
</html>`);
    }

    res.json({ success: true, message: 'You have been successfully unsubscribed.' });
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
              <p style="margin:0 0 6px 0;">You received this email because you subscribed to updates on <a href="https://traveldiaries.live" style="color:#0d9488;text-decoration:none;">traveldiaries.live</a>.</p>
              <p style="margin:0;"><a href="https://traveldiaries.live/api/newsletter/unsubscribe?email=${encodeURIComponent(sub.email)}" style="color:#94a3b8;text-decoration:underline;">Click here to unsubscribe anytime</a></p>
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

// Admin Direct Email: send official message to an individual collaborator, partner, or user
router.post(
  '/send-individual',
  verifyToken,
  verifyAdmin,
  validate(sendIndividualSchema),
  handle(async (req, res) => {
    const { recipientEmail, subject, content } = req.body;
    const resendApiKey = process.env.RESEND_API_KEY;

    if (!resendApiKey) {
      return res.status(503).json({ message: 'Resend API key not configured on server.' });
    }

    try {
      const fromEmail = process.env.RESEND_FROM || 'Travel Diaries <contact@traveldiaries.live>';
      const clientUrl = process.env.CLIENT_URL || 'https://traveldiaries.live';

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipientEmail],
          subject,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:auto;padding:32px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;color:#1e293b;line-height:1.6;">
              <div style="border-bottom:2px solid #0d9488;padding-bottom:16px;margin-bottom:24px;">
                <h1 style="color:#0f766e;margin:0;font-size:24px;letter-spacing:-0.5px;">Travel<span style="color:#0d9488;">Diaries</span></h1>
              </div>
              <h2 style="color:#0f172a;font-size:20px;margin-bottom:16px;">${subject}</h2>
              <div style="font-size:15px;white-space:pre-wrap;color:#334155;line-height:1.7;">${content}</div>
              <div style="margin-top:36px;padding-top:20px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;line-height:1.6;">
                <p style="margin:0 0 6px 0;">Official message sent by the Travel Diaries Editorial & Administrative Team.</p>
                <p style="margin:0;"><a href="${clientUrl}" style="color:#0d9488;text-decoration:none;">traveldiaries.live</a> &bull; Authentic travel intelligence</p>
              </div>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return res.status(502).json({ message: err.message || 'Failed to dispatch via Resend' });
      }

      res.json({ success: true, message: `Official email sent to ${recipientEmail}!` });
    } catch (err) {
      res.status(502).json({ message: `Email sending failed: ${err.message}` });
    }
  })
);

router.get(
  '/',
  verifyToken,
  verifyAdmin,
  handle(async (req, res) => {
    const [total, latest] = await Promise.all([
      Subscriber.countDocuments({ unsubscribedAt: null }),
      Subscriber.find({ unsubscribedAt: null }).sort({ createdAt: -1 }).limit(100).select('email name source createdAt').lean(),
    ]);
    res.json({ total, latest });
  })
);

export default router;
