import mongoose from 'mongoose';
import Post from '../models/post.model.js';
import { errorHandler } from '../utils/error.js';
import { escapeRegex, asString } from '../utils/sanitize.js';
import NodeCache from 'node-cache';

// Listing pages are the busiest public reads; a short cache absorbs traffic spikes.
const CACHE_TTL_SECONDS = Number(process.env.POST_CACHE_TTL_SECONDS ?? (process.env.NODE_ENV === 'test' ? 0 : 60));
const postCache = new NodeCache({ stdTTL: CACHE_TTL_SECONDS, checkperiod: 120, useClones: false, maxKeys: 2000 });

export const clearPostCache = () => postCache.flushAll();

export const createPostService = async (postData, userId) => {
  const slug = postData.title
    .split(' ')
    .join('-')
    .toLowerCase()
    .replace(/[^a-zA-Z0-9-]/g, '');
  if (!slug) throw errorHandler(400, 'Title must contain letters or numbers');
  const newPost = new Post({ ...postData, slug, userId });
  const savedPost = await newPost.save();
  clearPostCache();
  return savedPost;
};

export const getPostsService = async (query) => {
  if (!CACHE_TTL_SECONDS) return findPosts(query);
  const key = JSON.stringify(
    Object.entries(query)
      .filter(([, v]) => typeof v === 'string')
      .sort(([a], [b]) => a.localeCompare(b))
  );
  const cached = postCache.get(key);
  if (cached) return cached;
  const result = await findPosts(query);
  try {
    postCache.set(key, result);
  } catch {
    // Cache full (maxKeys); serve uncached.
  }
  return result;
};

const findPosts = async (query) => {
  const startIndex = Math.max(parseInt(query.startIndex) || 0, 0);
  const limit = Math.min(Math.max(parseInt(query.limit) || 9, 1), 50);
  const sortDirection = query.order === 'asc' ? 1 : -1;
  const userId = asString(query.userId);
  const category = asString(query.category);
  const region = asString(query.region);
  const slug = asString(query.slug);
  const postId = asString(query.postId);
  if (postId && !mongoose.isValidObjectId(postId)) {
    return { posts: [], totalPosts: 0, lastMonthPosts: 0 };
  }
  const searchTerm = asString(query.searchTerm)?.trim().slice(0, 100);
  const searchPattern = searchTerm && escapeRegex(searchTerm);
  const searchWords = searchTerm
    ? searchTerm.split(' ').filter((w) => w.length > 1).slice(0, 8).map(escapeRegex)
    : [];

  const posts = await Post.find({
    ...(userId && { userId }),
    ...(category && { category }),
    ...(region && { region }),
    ...(slug && { slug }),
    ...(postId && { _id: postId }),
    ...(query.hasVideo === 'true' && { videoUrl: { $nin: [null, ''] } }),
    ...(searchPattern && {
      $or: [
        { title: { $regex: searchPattern, $options: 'i' } },
        { content: { $regex: searchPattern, $options: 'i' } },
        { slug: { $regex: searchPattern, $options: 'i' } },
        { state: { $regex: searchPattern, $options: 'i' } },
        { category: { $regex: searchPattern, $options: 'i' } },
        { highlights: { $elemMatch: { $regex: searchPattern, $options: 'i' } } },
        ...searchWords.flatMap(word => [
          { title: { $regex: word, $options: 'i' } },
          { content: { $regex: word, $options: 'i' } },
          { slug: { $regex: word, $options: 'i' } },
          { state: { $regex: word, $options: 'i' } },
        ]),
      ],
    }),
  })
    .sort({ updatedAt: sortDirection })
    .skip(startIndex)
    .limit(limit)
    .lean();

  const totalPosts = await Post.estimatedDocumentCount();
  const now = new Date();
  const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  const lastMonthPosts = await Post.countDocuments({ createdAt: { $gte: oneMonthAgo } });

  return { posts, totalPosts, lastMonthPosts };
};

export const deletePostService = async (postId) => {
  await Post.findByIdAndDelete(postId);
  clearPostCache();
  return 'The post has been deleted';
};

const UPDATABLE_FIELDS = [
  'title',
  'content',
  'category',
  'image',
  'images',
  'videoUrl',
  'region',
  'state',
  'coordinates',
  'bestSeason',
  'nearestHubs',
  'budgetINR',
  'permits',
  'highlights',
  'waypoints',
];

export const updatePostService = async (postId, updateData) => {
  const changes = Object.fromEntries(
    UPDATABLE_FIELDS.filter((field) => updateData[field] !== undefined).map((field) => [field, updateData[field]])
  );
  const updatedPost = await Post.findByIdAndUpdate(postId, { $set: changes }, { new: true, runValidators: true });
  if (!updatedPost) throw errorHandler(404, 'Post not found');
  clearPostCache();
  return updatedPost;
};
