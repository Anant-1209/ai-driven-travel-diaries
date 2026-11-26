import express from 'express';
import { z } from 'zod';
import { verifyToken } from '../utils/verifyUser.js';
import { validate } from '../middlewares/validate.middleware.js';
import { messageLimiter } from '../middlewares/rateLimiter.js';
import { objectId } from '../validations/trip.validation.js';
import { sendMessage, getMessages, getConversations } from '../controllers/message.controller.js';

const router = express.Router();

const sendSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ text: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message is too long') }),
});
const chatSchema = z.object({ params: z.object({ id: objectId }) });

router.post('/send/:id', verifyToken, messageLimiter, validate(sendSchema), sendMessage);
router.get('/conversations', verifyToken, getConversations);
router.get('/:id', verifyToken, validate(chatSchema), getMessages);

export default router;
