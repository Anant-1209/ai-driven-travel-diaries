import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import User from '../models/user.model.js';
import { getAllowedOrigins } from '../utils/origins.js';
import { redis } from '../utils/redis.js';
import { logger } from '../utils/logger.js';

let io;

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_ROOMS_PER_SOCKET = 20;
const userRoom = (userId) => `user:${userId}`;

const readAccessToken = (cookieHeader = '') => {
  const entry = cookieHeader
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith('access_token='));
  return entry ? decodeURIComponent(entry.slice('access_token='.length)) : null;
};

// Same rules as HTTP auth: the account must still exist and the session must not be revoked.
const identify = async (token) => {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
  const user = await User.findById(payload.id).select('username passwordChangedAt').lean();
  if (!user) return null;
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return null;
  return { id: String(user._id), username: user.username };
};

// Counts are per server instance; good enough for a "people reading now" hint.
const emitReaderCount = (postId) => {
  const room = io.sockets.adapter.rooms.get(postId);
  io.to(postId).emit('activeReadersUpdate', room ? room.size : 0);
};

export const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
    // Clients only send tiny events; reject anything large.
    maxHttpBufferSize: 10 * 1024,
  });

  if (redis) {
    const sub = redis.duplicate();
    sub.on('error', (err) => logger.error(`Redis (socket) error: ${err.message}`));
    sub
      .connect()
      .then(() => io.adapter(createAdapter(redis, sub)))
      .catch((err) => logger.error(`Socket.io Redis adapter failed: ${err.message}`));
  }

  // Guests may connect (live reader counts); only a valid JWT cookie identifies a user.
  io.use(async (socket, next) => {
    try {
      const user = await identify(readAccessToken(socket.handshake.headers.cookie));
      socket.data.userId = user?.id ?? null;
      socket.data.username = user?.username ?? null;
    } catch (err) {
      logger.warn(`Socket auth lookup failed: ${err.message}`);
      socket.data.userId = null;
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.data.userId) {
      socket.join(userRoom(socket.data.userId));
    }

    // Room names must be post IDs; otherwise a client could join another socket's private room.
    socket.on('joinPost', (postId) => {
      if (typeof postId !== 'string' || !OBJECT_ID.test(postId)) return;
      if (socket.rooms.size > MAX_ROOMS_PER_SOCKET) return;
      socket.join(postId);
      emitReaderCount(postId);
    });

    socket.on('leavePost', (postId) => {
      if (typeof postId !== 'string' || !OBJECT_ID.test(postId)) return;
      socket.leave(postId);
      emitReaderCount(postId);
    });

    // Typing names come from the verified account, not from what the client claims.
    // `payload` may be null/anything: destructuring it directly would crash the process.
    socket.on('typing', (payload) => {
      const postId = payload?.postId;
      if (!socket.data.username) return;
      if (typeof postId !== 'string' || !OBJECT_ID.test(postId) || !socket.rooms.has(postId)) return;
      socket.to(postId).emit('userTyping', socket.data.username);
    });

    socket.on('stopTyping', (payload) => {
      const postId = payload?.postId;
      if (typeof postId !== 'string' || !OBJECT_ID.test(postId) || !socket.rooms.has(postId)) return;
      socket.to(postId).emit('userStoppedTyping');
    });
  });

  return io;
};

export const getIo = () => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

export const notifyUser = (userId, event, data) => {
  if (io && userId) {
    io.to(userRoom(String(userId))).emit(event, data);
  }
};
