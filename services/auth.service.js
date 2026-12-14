import crypto from 'crypto';
import User from '../models/user.model.js';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { errorHandler } from '../utils/error.js';
import { sendVerificationEmail } from './email.service.js';
import { createAvatarUrl, LEGACY_DEFAULT_PROFILE_PICTURE } from '../utils/avatar.js';

export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_CODE_RESEND_DELAY_MS = 60 * 1000;
const MAX_EMAIL_CODE_ATTEMPTS = 5;

export const signToken = (user) =>
  jwt.sign({ id: user._id, isAdmin: user.isAdmin }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_TTL_SECONDS,
  });

// Compared against when the email does not exist, so response time doesn't reveal registered emails.
const DUMMY_HASH = bcryptjs.hashSync('not-a-real-password', 10);

const withoutSecrets = (user) => {
  const {
    password,
    passwordChangedAt,
    emailVerificationCodeHash,
    emailVerificationExpiresAt,
    emailVerificationSentAt,
    emailVerificationAttempts,
    ...rest
  } = user._doc;
  return rest;
};

const hashEmailCode = (userId, code) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${userId}:${code}`).digest('hex');

const issueEmailVerificationCode = async (user) => {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  user.emailVerificationCodeHash = hashEmailCode(user._id, code);
  user.emailVerificationExpiresAt = new Date(Date.now() + EMAIL_CODE_TTL_MS);
  user.emailVerificationSentAt = new Date();
  user.emailVerificationAttempts = 0;
  await user.save();
  await sendVerificationEmail({ email: user.email, username: user.username, code });
};

const verificationFields =
  '+emailVerificationCodeHash +emailVerificationExpiresAt +emailVerificationSentAt +emailVerificationAttempts';

// Verifying ID tokens only needs the project ID, no service account.
const firebaseAuth = () => {
  if (!getApps().length) {
    initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
  }
  return getAuth();
};

export const signupService = async (userData) => {
  const { username, email, password } = userData;

  // Check for duplicate email
  const existingEmail = await User.findOne({ email: email.toLowerCase() });
  if (existingEmail) {
    throw errorHandler(400, 'An account with this email address already exists. Please sign in.');
  }

  // Check for duplicate username
  const existingUsername = await User.findOne({ username: username.toLowerCase() });
  if (existingUsername) {
    throw errorHandler(400, 'This username is already taken. Please choose another username.');
  }

  const hashedPassword = await bcryptjs.hash(password, 10);
  const newUser = new User({
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    password: hashedPassword,
  });
  newUser.profilePicture = createAvatarUrl(newUser.id);
  await newUser.save();
  await issueEmailVerificationCode(newUser);
  return { email: newUser.email };
};

export const signinService = async (credentials) => {
  const { email, password } = credentials;
  const validUser = await User.findOne({ email: email.toLowerCase() }).select(verificationFields);
  const validPassword = await bcryptjs.compare(password, validUser?.password || DUMMY_HASH);
  if (!validUser || !validPassword) throw errorHandler(401, 'Invalid email or password');
  if (!validUser.emailVerified) {
    throw errorHandler(403, 'Please verify your email address before signing in.');
  }
  if (validUser.profilePicture === LEGACY_DEFAULT_PROFILE_PICTURE) {
    validUser.profilePicture = createAvatarUrl(validUser.id);
    await validUser.save();
  }

  return { token: signToken(validUser), user: withoutSecrets(validUser) };
};

export const verifyEmailService = async ({ email, code }) => {
  const user = await User.findOne({ email: email.toLowerCase() }).select(verificationFields);
  if (!user || user.emailVerified || !user.emailVerificationCodeHash) {
    throw errorHandler(400, 'This verification code is invalid or expired. Request a new code and try again.');
  }
  if (user.emailVerificationExpiresAt <= new Date()) {
    user.emailVerificationCodeHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    user.emailVerificationAttempts = 0;
    await user.save();
    throw errorHandler(400, 'This verification code is invalid or expired. Request a new code and try again.');
  }
  if (user.emailVerificationAttempts >= MAX_EMAIL_CODE_ATTEMPTS) {
    throw errorHandler(429, 'Too many incorrect codes. Request a new code to continue.');
  }

  const expectedHash = Buffer.from(user.emailVerificationCodeHash, 'hex');
  const submittedHash = Buffer.from(hashEmailCode(user._id, code), 'hex');
  if (!crypto.timingSafeEqual(expectedHash, submittedHash)) {
    user.emailVerificationAttempts += 1;
    await user.save();
    throw errorHandler(400, 'This verification code is incorrect.');
  }

  user.emailVerified = true;
  user.emailVerificationCodeHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  user.emailVerificationSentAt = undefined;
  user.emailVerificationAttempts = 0;
  await user.save();
  return { email: user.email };
};

export const resendEmailVerificationService = async ({ email }) => {
  const user = await User.findOne({ email: email.toLowerCase() }).select(verificationFields);
  if (!user || user.emailVerified) return false;
  if (
    user.emailVerificationSentAt &&
    Date.now() - user.emailVerificationSentAt.getTime() < EMAIL_CODE_RESEND_DELAY_MS
  ) {
    return false;
  }
  await issueEmailVerificationCode(user);
  return true;
};

export const googleAuthService = async ({ idToken }) => {
  let decoded;
  try {
    decoded = await firebaseAuth().verifyIdToken(idToken);
  } catch {
    throw errorHandler(401, 'Google sign-in could not be verified. Please try again.');
  }
  if (!decoded.email || !decoded.email_verified) {
    throw errorHandler(401, 'Your Google account email is not verified.');
  }

  const email = decoded.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    const baseName = (decoded.name || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9]/g, '') || 'traveler';
    user = new User({
      username: `${baseName.slice(0, 20)}${crypto.randomInt(1000, 10000)}`,
      email,
      emailVerified: true,
      password: await bcryptjs.hash(crypto.randomBytes(32).toString('hex'), 10),
      profilePicture: decoded.picture || createAvatarUrl(crypto.randomUUID()),
    });
    await user.save();
  } else if (!user.emailVerified) {
    // Someone may have registered this email before its real owner (pre-account takeover).
    // The owner just proved control via Google, so revoke the unverified password and old sessions.
    user.password = await bcryptjs.hash(crypto.randomBytes(32).toString('hex'), 10);
    user.emailVerified = true;
    user.passwordChangedAt = new Date();
    await user.save();
  }

  if (user.profilePicture === LEGACY_DEFAULT_PROFILE_PICTURE) {
    user.profilePicture = createAvatarUrl(user.id);
    await user.save();
  }

  return { token: signToken(user), user: withoutSecrets(user) };
};
