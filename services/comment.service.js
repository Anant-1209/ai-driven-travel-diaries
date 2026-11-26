import Comment from '../models/comment.model.js';
import Post from '../models/post.model.js';
import { errorHandler } from '../utils/error.js';
import { logger } from '../utils/logger.js';
import { getIo, notifyUser } from '../socket/socketHandler.js';
import { checkToxicityService } from './ai.service.js';

const MAX_COMMENTS_PER_PAGE = 200;

const rejectIfToxic = async (content) => {
  if ((await checkToxicityService(content)) === 'TOXIC') {
    throw errorHandler(400, 'Your comment was flagged as inappropriate and could not be posted.');
  }
};

export const createCommentService = async (commentData, author) => {
  const post = await Post.findById(commentData.postId).select('userId slug').lean();
  if (!post) throw errorHandler(404, 'Destination not found');

  await rejectIfToxic(commentData.content);

  const newComment = await Comment.create({
    content: commentData.content,
    postId: commentData.postId,
    userId: author.id,
    rating: commentData.rating ?? 5,
    tripType: commentData.tripType || 'Family Trip',
    isWorthIt: commentData.isWorthIt || 'Worth It!',
    photoUrl: commentData.photoUrl || null,
    visitDate: commentData.visitDate || 'Recently Visited',
  });

  try {
    getIo().to(commentData.postId).emit('newComment', newComment);
    if (post.userId !== author.id) {
      notifyUser(post.userId, 'notification', {
        message: `${author.username || 'A traveler'} just commented on your travel story! ✍️`,
        postId: post._id,
        postSlug: post.slug,
      });
    }
  } catch (err) {
    logger.warn(`Socket emit failed: ${err.message}`);
  }

  return newComment;
};

export const getPostCommentsService = async (postId) => {
  return await Comment.find({ postId }).sort({ createdAt: -1 }).limit(MAX_COMMENTS_PER_PAGE);
};

// Single atomic update per toggle, so concurrent likes can't corrupt the counter.
export const likeCommentService = async (commentId, userId) => {
  let comment = await Comment.findOneAndUpdate(
    { _id: commentId, likes: { $ne: userId } },
    { $push: { likes: userId }, $inc: { numberOfLikes: 1 } },
    { new: true }
  );
  if (!comment) {
    comment = await Comment.findOneAndUpdate(
      { _id: commentId, likes: userId },
      { $pull: { likes: userId }, $inc: { numberOfLikes: -1 } },
      { new: true }
    );
  }
  if (!comment) throw errorHandler(404, 'Comment not found');

  try {
    getIo()
      .to(comment.postId)
      .emit('commentLiked', { commentId, likes: comment.likes, numberOfLikes: comment.numberOfLikes });
  } catch (err) {
    logger.warn(`Socket emit failed: ${err.message}`);
  }
  return comment;
};

export const editCommentService = async (commentId, content) => {
  await rejectIfToxic(content);
  return await Comment.findByIdAndUpdate(commentId, { content }, { new: true });
};

export const deleteCommentService = async (commentId) => {
  await Comment.findByIdAndDelete(commentId);
  return 'Comment has been deleted';
};

export const getCommentsService = async (query) => {
  const startIndex = Math.max(parseInt(query.startIndex) || 0, 0);
  const limit = Math.min(Math.max(parseInt(query.limit) || 9, 1), 50);
  const sortDirection = query.sort === 'desc' ? -1 : 1;
  const now = new Date();
  const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  const [comments, totalComments, lastMonthComments] = await Promise.all([
    Comment.find().sort({ createdAt: sortDirection }).skip(startIndex).limit(limit),
    Comment.countDocuments(),
    Comment.countDocuments({ createdAt: { $gte: oneMonthAgo } }),
  ]);

  return { comments, totalComments, lastMonthComments };
};
