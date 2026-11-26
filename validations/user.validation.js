import { z } from 'zod';

export const updateUserSchema = z.object({
  body: z.object({
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(25, 'Username must be at most 25 characters')
      .regex(/^[a-z0-9_]+$/, 'Username can only contain lowercase letters, numbers and underscores')
      .optional(),
    email: z.string().trim().email('Invalid email address').max(254).optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters')
      .optional(),
    profilePicture: z
      .string()
      .max(1000)
      .regex(/^(https:\/\/|\/uploads\/)[^\s"'<>]+$/, 'Profile picture must be an https URL or an upload')
      .optional(),
  }),
});

export const setRoleSchema = z.object({
  body: z.object({ isAdmin: z.boolean() }),
  params: z.object({ userId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid user id') }),
});
