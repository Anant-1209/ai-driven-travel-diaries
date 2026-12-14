import {
  signupService,
  signinService,
  googleAuthService,
  verifyEmailService,
  resendEmailVerificationService,
  TOKEN_TTL_SECONDS,
} from '../services/auth.service.js';

export const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
};

export const signup = async (req, res, next) => {
  try {
    const { email } = await signupService(req.body);
    res.status(201).json({ success: true, email, message: 'A verification code has been sent to your email address.' });
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req, res, next) => {
  try {
    const result = await verifyEmailService(req.body);
    res.json({ success: true, ...result, message: 'Email verified. You can now sign in.' });
  } catch (error) {
    next(error);
  }
};

export const resendEmailVerification = async (req, res, next) => {
  try {
    await resendEmailVerificationService(req.body);
    res.json({
      success: true,
      message: 'If this address needs verification, a code has been sent. Wait one minute before requesting another.',
    });
  } catch (error) {
    next(error);
  }
};

export const signin = async (req, res, next) => {
  try {
    const { token, user } = await signinService(req.body);
    res
      .status(200)
      .cookie('access_token', token, { ...authCookieOptions, maxAge: TOKEN_TTL_SECONDS * 1000 })
      .json(user);
  } catch (error) {
    next(error);
  }
};

export const google = async (req, res, next) => {
  try {
    const { token, user } = await googleAuthService(req.body);
    res
      .status(200)
      .cookie('access_token', token, { ...authCookieOptions, maxAge: TOKEN_TTL_SECONDS * 1000 })
      .json(user);
  } catch (error) {
    next(error);
  }
};
