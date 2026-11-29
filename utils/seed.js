import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Post from '../models/post.model.js';
import User from '../models/user.model.js';
import { posts } from './seedData.js';
import { logger } from './logger.js';

dotenv.config();

const mongoURI = process.env.MONGO_URI;

export const seedDatabase = async ({ force = false, upsert = false } = {}) => {
  if (!mongoURI) {
    logger.error('MONGO_URI is missing in environment variables');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoURI);
    logger.info('Connected to MongoDB for seeding');

    const realUser = await User.findOne({});
    const authorId = realUser ? realUser._id.toString() : '65f123456789012345678901';

    if (upsert) {
      logger.info('Safe Upsert mode: Updating curated destinations with verified authentic photos...');
      let updatedCount = 0;
      for (const p of posts) {
        await Post.findOneAndUpdate(
          { slug: p.slug },
          {
            $set: {
              title: p.title,
              content: p.content,
              image: p.image,
              category: p.category,
              region: p.region,
              state: p.state,
              coordinates: p.coordinates,
              bestSeason: p.bestSeason,
              nearestHubs: p.nearestHubs,
              budgetINR: p.budgetINR,
              permits: p.permits,
              highlights: p.highlights,
              waypoints: p.waypoints,
              isVerified: true,
              verifiedAt: new Date('2026-11-29T00:00:00.000Z'),
              verifiedBy: authorId,
            },
            $setOnInsert: {
              userId: authorId,
            },
          },
          { upsert: true, new: true }
        );
        updatedCount++;
      }
      logger.info(`Successfully upserted ${updatedCount} verified destinations without deleting user posts.`);
      await mongoose.disconnect();
      return;
    }

    const existingCount = await Post.countDocuments();
    if (existingCount > 0 && !force) {
      logger.info(`Database already contains ${existingCount} posts. Skipping seed (use --upsert or --force).`);
      await mongoose.disconnect();
      return;
    }

    if (force) {
      logger.warn('Force flag detected: clearing existing posts...');
      await Post.deleteMany({});
    }

    const formattedPosts = posts.map((p) => ({
      ...p,
      userId: authorId,
    }));

    await Post.insertMany(formattedPosts);
    logger.info(`Successfully seeded ${formattedPosts.length} destinations into database.`);

    await mongoose.disconnect();
    logger.info('Database connection closed.');
  } catch (error) {
    logger.error(`Seeding error: ${error.message}`);
    process.exit(1);
  }
};

// If run directly from CLI
if (process.argv[1]?.endsWith('seed.js')) {
  const isForce = process.argv.includes('--force');
  const isUpsert = process.argv.includes('--upsert');
  seedDatabase({ force: isForce, upsert: isUpsert });
}
