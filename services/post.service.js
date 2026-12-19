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
  const sortDirection = (query.order ?? query.sort) === 'asc' ? 1 : -1;
  const userId = asString(query.userId);
  const category = asString(query.category);
  const region = asString(query.region);
  const state = asString(query.state);
  const slug = asString(query.slug);
  const postId = asString(query.postId);
  const source = asString(query.source);
  const isVerifiedParam = asString(query.isVerified);
  const destinationOnly = asString(query.destinationOnly) === 'true';
  if (postId && !mongoose.isValidObjectId(postId)) {
    return { posts: [], totalPosts: 0, lastMonthPosts: 0 };
  }
  const searchTerm = asString(query.searchTerm)?.trim().slice(0, 100);
  const searchPattern = searchTerm && escapeRegex(searchTerm);

  // Filter out ultra-common category descriptors so searching "aare ware beach" does not flood with every beach in India
  const CATEGORY_STOPWORDS = new Set([
    'beach', 'beaches', 'fort', 'forts', 'temple', 'temples', 'lake', 'lakes',
    'hill', 'hills', 'city', 'cities', 'place', 'places', 'waterfall', 'waterfalls',
    'travel', 'tour', 'trip', 'best', 'top', 'guide', 'stay', 'resort', 'valley', 'valleys'
  ]);

  const rawWords = searchTerm ? searchTerm.split(/\s+/).filter((w) => w.length > 1) : [];
  const meaningfulWords = rawWords.filter((w) => !CATEGORY_STOPWORDS.has(w.toLowerCase()));
  // If user only searched a single stopword (e.g. "beach"), use it. Otherwise use meaningful words.
  const searchWords = (meaningfulWords.length > 0 ? meaningfulWords : rawWords).slice(0, 8).map(escapeRegex);

  const candidates = await Post.find({
    ...(userId && { userId }),
    ...(category && { category }),
    ...(region && { region }),
    ...(state && { state }),
    ...(slug && { slug }),
    ...(postId && { _id: postId }),
    ...(source && { source }),
    ...(isVerifiedParam === 'true' && { isVerified: true }),
    ...(isVerifiedParam === 'false' && { isVerified: { $ne: true } }),
    ...(query.hasVideo === 'true' && { videoUrl: { $nin: [null, ''] } }),
    ...(searchPattern && {
      $or: destinationOnly
        ? [
            { title: { $regex: searchPattern, $options: 'i' } },
            { slug: { $regex: searchPattern, $options: 'i' } },
          ]
        : [
            { title: { $regex: searchPattern, $options: 'i' } },
            { slug: { $regex: searchPattern, $options: 'i' } },
            { content: { $regex: searchPattern, $options: 'i' } },
            { state: { $regex: searchPattern, $options: 'i' } },
            { category: { $regex: searchPattern, $options: 'i' } },
            { highlights: { $elemMatch: { $regex: searchPattern, $options: 'i' } } },
            { 'waypoints.name': { $regex: searchPattern, $options: 'i' } },
            { 'waypoints.description': { $regex: searchPattern, $options: 'i' } },
            ...searchWords.flatMap((word) => [
              { title: { $regex: word, $options: 'i' } },
              { slug: { $regex: word, $options: 'i' } },
              { highlights: { $elemMatch: { $regex: word, $options: 'i' } } },
              { 'waypoints.name': { $regex: word, $options: 'i' } },
            ]),
          ],
    }),
  })
    .sort({ updatedAt: sortDirection })
    .skip(searchTerm ? 0 : startIndex)
    .limit(searchTerm ? Math.min(startIndex + limit + 90, 200) : limit)
    .lean();

  // Relevance ranking when a search term is specified
  if (searchTerm && candidates.length > 1) {
    const termLower = searchTerm.toLowerCase();
    candidates.sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;
      const titleA = (a.title || '').toLowerCase();
      const titleB = (b.title || '').toLowerCase();
      const slugA = (a.slug || '').toLowerCase();
      const slugB = (b.slug || '').toLowerCase();
      const wpA = (a.waypoints || []).map((w) => (w.name || '').toLowerCase()).join(' ');
      const wpB = (b.waypoints || []).map((w) => (w.name || '').toLowerCase()).join(' ');

      if (titleA.includes(termLower) || slugA.includes(termLower)) scoreA += 100;
      if (titleB.includes(termLower) || slugB.includes(termLower)) scoreB += 100;

      if (wpA.includes(termLower)) scoreA += 80;
      if (wpB.includes(termLower)) scoreB += 80;

      for (const w of searchWords) {
        const cleanW = w.replace(/\\/g, '').toLowerCase();
        if (titleA.includes(cleanW) || slugA.includes(cleanW)) scoreA += 20;
        if (titleB.includes(cleanW) || slugB.includes(cleanW)) scoreB += 20;
        if (wpA.includes(cleanW)) scoreA += 15;
        if (wpB.includes(cleanW)) scoreB += 15;
      }

      return scoreB - scoreA || sortDirection * (new Date(a.updatedAt) - new Date(b.updatedAt));
    });
  }
  const posts = searchTerm
    ? candidates.slice(startIndex, startIndex + limit)
    : candidates;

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
  'isVerified',
  'verifiedAt',
  'verifiedBy',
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

export const verifyPostService = async (postId, userId, verified = true) => {
  const post = await Post.findById(postId);
  if (!post) throw errorHandler(404, 'Post not found');
  post.isVerified = Boolean(verified);
  post.verifiedAt = verified ? new Date() : null;
  post.verifiedBy = verified ? userId : null;
  const saved = await post.save();
  clearPostCache();
  return saved;
};
