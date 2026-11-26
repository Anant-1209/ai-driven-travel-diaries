import express from 'express';
import { verifyToken } from '../utils/verifyUser.js';
import {
  createComment,
  deleteComment,
  editComment,
  getPostComments,
  getcomments,
  likeComment,
} from '../controllers/comment.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { writeLimiter } from '../middlewares/rateLimiter.js';
import {
  createCommentSchema,
  editCommentSchema,
  commentIdSchema,
  postIdSchema,
} from '../validations/comment.validation.js';

const router = express.Router();

router.post('/create', verifyToken, writeLimiter, validate(createCommentSchema), createComment);
router.get('/getPostComments/:postId', validate(postIdSchema), getPostComments);
router.put('/likeComment/:commentId', verifyToken, validate(commentIdSchema), likeComment);
router.put('/editComment/:commentId', verifyToken, writeLimiter, validate(editCommentSchema), editComment);
router.delete('/deleteComment/:commentId', verifyToken, validate(commentIdSchema), deleteComment);
router.get('/getcomments', verifyToken, getcomments);

export default router;
