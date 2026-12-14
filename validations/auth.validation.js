import { z } from 'zod';

export const signupSchema = z.object({
  body: z.object({
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(25, 'Username must be at most 25 characters')
      .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
      .refine((s) => !s.includes(' '), 'Username cannot contain spaces')
      .refine((s) => s === s.toLowerCase(), 'Username must be lowercase'),
    email: z.string().trim().email('Invalid email address').max(254),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'),
  }),
});

export const googleAuthSchema = z.object({
  body: z.object({
    idToken: z.string().min(1, 'Google credential is required').max(4096),
  }),
});

export const signinSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Invalid email address').max(254),
    password: z.string().min(1, 'Password is required').max(200),
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Invalid email address').max(254),
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  }),
});

export const resendEmailVerificationSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Invalid email address').max(254),
  }),
});
