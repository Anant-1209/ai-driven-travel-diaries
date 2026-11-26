import { z } from 'zod';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const label = z.string().trim().max(40).optional();

export const createCommentSchema = z.object({
  body: z.object({
    content: z.string().trim().min(1, 'Comment cannot be empty').max(200, 'Comment is too long'),
    postId: objectId,
    userId: objectId,
    rating: z.coerce.number().int().min(1).max(5).optional(),
    tripType: label,
    isWorthIt: label,
    visitDate: label,
    photoUrl: z
      .string()
      .trim()
      .max(1000)
      .regex(/^(https:\/\/|\/uploads\/)[^\s"'<>]+$/, 'Photo must be an https link or an upload')
      .nullish(),
  }),
});

export const editCommentSchema = z.object({
  params: z.object({ commentId: objectId }),
  body: z.object({
    content: z.string().trim().min(1, 'Comment cannot be empty').max(200, 'Comment is too long'),
  }),
});

export const commentIdSchema = z.object({ params: z.object({ commentId: objectId }) });

export const postIdSchema = z.object({ params: z.object({ postId: objectId }) });
