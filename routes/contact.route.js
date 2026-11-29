import express from 'express';
import Inquiry from '../models/inquiry.model.js';
import User from '../models/user.model.js';
import { apiLimiter } from '../middlewares/rateLimiter.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const ROLE_LABELS = {
  creator: 'Content Creator / Photographer',
  board: 'Tourism Board / Authority',
  host: 'Local Guide / Homestay Host',
  business: 'Brand / Business Partner',
};

router.post('/', apiLimiter, async (req, res) => {
  try {
    const { name, email, role, message } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({ message: 'Name, email, and message are required.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }

    const cleanName = name.trim().slice(0, 120);
    const cleanEmail = email.trim().toLowerCase().slice(0, 254);
    const cleanRole = (role || 'creator').trim().slice(0, 60);
    const cleanMessage = message.trim().slice(0, 4000);
    const roleLabel = ROLE_LABELS[cleanRole] || cleanRole;

    const resendApiKey = process.env.RESEND_API_KEY;
    let adminEmail = process.env.ADMIN_EMAIL;
    if (!adminEmail) {
      const adminDoc = await User.findOne({ isAdmin: true }).select('email').lean();
      adminEmail = adminDoc?.email || 'a2000anantsahu@gmail.com';
    }
    const fromEmail = process.env.RESEND_FROM || 'Travel Diaries <newsletter@traveldiaries.live>';

    let deliveredViaResend = false;

    if (resendApiKey) {
      try {
        const payload = {
          from: fromEmail,
          to: [adminEmail],
          reply_to: cleanEmail,
          subject: `[Collaboration Proposal] ${roleLabel} - ${cleanName}`,
          html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;color:#1e293b;">
            <div style="border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:20px;">
              <h1 style="color:#0f766e;margin:0;font-size:22px;letter-spacing:-0.5px;">Travel<span style="color:#0d9488;">Diaries</span></h1>
              <p style="margin:4px 0 0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.1em;font-weight:600;">New Collaboration Proposal</p>
            </div>

            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin-bottom:20px;">
              <p style="margin:0 0 8px;font-size:14px;"><strong>From:</strong> ${cleanName}</p>
              <p style="margin:0 0 8px;font-size:14px;"><strong>Email:</strong> <a href="mailto:${cleanEmail}" style="color:#0d9488;font-weight:600;">${cleanEmail}</a></p>
              <p style="margin:0;font-size:14px;"><strong>Category:</strong> <span style="display:inline-block;background:#0d9488;color:#ffffff;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:bold;">${roleLabel}</span></p>
            </div>

            <div style="margin-bottom:24px;">
              <h3 style="font-size:14px;text-transform:uppercase;color:#64748b;letter-spacing:0.05em;margin-bottom:8px;">Proposal Details:</h3>
              <div style="font-size:15px;line-height:1.6;white-space:pre-wrap;background:#f8fafc;padding:16px;border-radius:12px;border:1px solid #e2e8f0;color:#334155;">${cleanMessage}</div>
            </div>

            <div style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:12px;color:#64748b;">
              <span>💡 Simply click <strong>Reply</strong> in your Gmail to answer ${cleanName} directly.</span>
            </div>
          </div>`,
        };

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify(payload),
        });

        if (resendRes.ok) {
          deliveredViaResend = true;
          logger.info(`[Contact] Inquiry from ${cleanEmail} forwarded to admin ${adminEmail}`);
        } else {
          const errData = await resendRes.json().catch(() => ({}));
          logger.warn(`[Contact] Resend dispatch failed: ${errData.message || resendRes.statusText}`);
        }
      } catch (mailErr) {
        logger.error(`[Contact] Resend network error: ${mailErr.message}`);
      }
    }

    const savedInquiry = await Inquiry.create({
      name: cleanName,
      email: cleanEmail,
      role: cleanRole,
      message: cleanMessage,
      deliveredViaResend,
    });

    res.status(201).json({
      success: true,
      message: 'Your inquiry has been successfully sent. We will review it and reply within 24–48 hours.',
      inquiryId: savedInquiry._id,
    });
  } catch (error) {
    logger.error(`[Contact] Error: ${error.message}`);
    res.status(500).json({ message: 'Internal server error while processing your inquiry.' });
  }
});

export default router;
