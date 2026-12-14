import { errorHandler } from '../utils/error.js';
import { logger } from '../utils/logger.js';

const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

export const sendVerificationEmail = async ({ email, username, code }) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw errorHandler(503, 'Email verification is not configured. Please try again later.');
  }

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'Travel Diaries <newsletter@traveldiaries.live>',
        to: [email],
        subject: 'Your Travel Diaries verification code',
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#1e293b">
          <h1 style="color:#0f766e">Welcome to Travel Diaries</h1>
          <p>Hi ${escapeHtml(username)}, use this code to verify your email address:</p>
          <p style="font-size:30px;font-weight:bold;letter-spacing:8px;color:#0f766e">${code}</p>
          <p>This code expires in 10 minutes. If you did not create an account, you can ignore this email.</p>
        </div>`,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    logger.error(`Email verification delivery failed: ${error.message}`);
    throw errorHandler(503, 'We could not send your verification email. Please try again shortly.');
  }

  if (!response.ok) {
    logger.error(`Email verification delivery failed: Resend returned HTTP ${response.status}`);
    throw errorHandler(503, 'We could not send your verification email. Please try again shortly.');
  }
};
