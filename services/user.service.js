import mongoose from 'mongoose';
import User from '../models/user.model.js';
import Trip from '../models/trip.model.js';
import Story from '../models/story.model.js';
import Post from '../models/post.model.js';
import Comment from '../models/comment.model.js';
import Message from '../models/message.model.js';
import Conversation from '../models/conversation.model.js';
import bcryptjs from 'bcryptjs';
import { errorHandler } from '../utils/error.js';

const PRIVATE_FIELDS = '-password -passwordChangedAt';

const withoutSecrets = (user) => {
  const { password, passwordChangedAt, ...rest } = user._doc;
  return rest;
};

export const updateUserService = async (userId, updateData) => {
  const changes = {};
  if (updateData.username !== undefined) changes.username = updateData.username;
  if (updateData.profilePicture !== undefined) changes.profilePicture = updateData.profilePicture;
  if (updateData.email !== undefined) {
    changes.email = updateData.email.toLowerCase();
    changes.emailVerified = false;
  }
  if (updateData.password) {
    changes.password = await bcryptjs.hash(updateData.password, 10);
    // Signs out every other device; the caller re-issues a cookie for this one.
    changes.passwordChangedAt = new Date();
  }

  const updatedUser = await User.findByIdAndUpdate(userId, { $set: changes }, { new: true, runValidators: true });
  if (!updatedUser) throw errorHandler(404, 'User not found');
  return withoutSecrets(updatedUser);
};

export const deleteUserService = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw errorHandler(404, 'User not found');
  if (user.isAdmin && (await User.countDocuments({ isAdmin: true })) <= 1) {
    throw errorHandler(400, 'The last admin cannot be deleted. Make someone else admin first.');
  }
  await user.deleteOne();
  // Remove the person's own content and private data; destination guides they authored stay.
  await Promise.all([
    Trip.deleteMany({ userId: user._id }),
    Story.deleteMany({ userId: user._id }),
    Comment.deleteMany({ userId: String(user._id) }),
    Message.deleteMany({ $or: [{ senderId: user._id }, { receiverId: user._id }] }),
    Conversation.deleteMany({ participants: user._id }),
  ]);
  return 'User has been deleted';
};

export const setAdminService = async (actingUserId, targetUserId, isAdmin) => {
  if (actingUserId === targetUserId) {
    throw errorHandler(400, 'You cannot change your own admin role');
  }
  const user = await User.findByIdAndUpdate(targetUserId, { $set: { isAdmin } }, { new: true });
  if (!user) throw errorHandler(404, 'User not found');
  return withoutSecrets(user);
};

export const getUsersService = async (query) => {
  const startIndex = Math.max(parseInt(query.startIndex) || 0, 0);
  const limit = Math.min(Math.max(parseInt(query.limit) || 9, 1), 50);
  const sortDirection = query.sort === 'asc' ? 1 : -1;

  const now = new Date();
  const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  const [users, totalUsers, lastMonthUsers] = await Promise.all([
    User.find().sort({ createdAt: sortDirection }).skip(startIndex).limit(limit).select(PRIVATE_FIELDS).lean(),
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: oneMonthAgo } }),
  ]);

  return { users, totalUsers, lastMonthUsers };
};

export const getUserService = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw errorHandler(404, 'User not found');
  return withoutSecrets(user);
};

export const getPublicProfileService = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) throw errorHandler(404, 'User not found');
  const user = await User.findById(userId).select('username profilePicture isAdmin createdAt').lean();
  if (!user) throw errorHandler(404, 'User not found');
  return user;
};

export const savePostService = async (userId, postId) => {
  if (!mongoose.isValidObjectId(postId)) throw errorHandler(404, 'Post not found');
  const user = await User.findById(userId).select('savedPosts');
  if (!user) throw errorHandler(404, 'User not found');

  const isSaved = user.savedPosts.some((id) => String(id) === postId);
  if (!isSaved && !(await Post.exists({ _id: postId }))) throw errorHandler(404, 'Post not found');

  const updated = await User.findByIdAndUpdate(
    userId,
    isSaved ? { $pull: { savedPosts: postId } } : { $addToSet: { savedPosts: postId } },
    { new: true }
  ).select('savedPosts');
  return { message: isSaved ? 'Post unsaved' : 'Post saved', savedPosts: updated.savedPosts };
};

export const getSavedPostsService = async (userId) => {
  const user = await User.findById(userId).populate('savedPosts');
  if (!user) throw errorHandler(404, 'User not found');
  // Posts deleted after being saved come back as null.
  return user.savedPosts.filter(Boolean);
};
