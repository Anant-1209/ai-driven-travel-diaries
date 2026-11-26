import Conversation from '../models/conversation.model.js';
import Message from '../models/message.model.js';
import User from '../models/user.model.js';
import { notifyUser } from '../socket/socketHandler.js';
import { errorHandler } from '../utils/error.js';

const MAX_MESSAGES = 200;

export const sendMessage = async (req, res, next) => {
  try {
    const { text } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user.id;

    if (receiverId === senderId) return next(errorHandler(400, 'You cannot message yourself'));
    if (!(await User.exists({ _id: receiverId }))) return next(errorHandler(404, 'User not found'));

    const between = { participants: { $all: [senderId, receiverId], $size: 2 } };
    const lastMessage = { text, senderId, seen: false };
    const conversation =
      (await Conversation.findOneAndUpdate(between, { $set: { lastMessage } }, { new: true })) ||
      (await Conversation.create({ participants: [senderId, receiverId], lastMessage }));

    const newMessage = await Message.create({
      senderId,
      receiverId,
      text,
      conversationId: conversation._id,
    });

    notifyUser(receiverId, 'newMessage', newMessage);
    
    // Notification: Alert receiver with actual sender username & direct chat link
    const sender = await User.findById(senderId).select('username profilePicture').lean();
    const senderName = sender?.username || req.user.username || 'A traveler';
    notifyUser(receiverId, 'notification', { 
      message: `New message from ${senderName}`, 
      type: 'MESSAGE',
      senderId,
      url: `/chat?userId=${senderId}`,
    });

    res.status(201).json(newMessage);
  } catch (error) {
    next(error);
  }
};

export const getMessages = async (req, res, next) => {
  try {
    const { id: userToChatId } = req.params;
    const senderId = req.user.id;

    const conversation = await Conversation.findOne({
      participants: { $all: [senderId, userToChatId], $size: 2 },
    });

    if (!conversation) return res.status(200).json([]);

    // Latest messages first from the DB, then oldest-first for display.
    const messages = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(MAX_MESSAGES)
      .lean();

    res.status(200).json(messages.reverse());
  } catch (error) {
    next(error);
  }
};

export const getConversations = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const conversations = await Conversation.find({ participants: userId })
      .populate('participants', 'username profilePicture')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    // Return only the other person in each conversation for easier frontend use.
    const filteredConversations = conversations.map((conv) => {
      const otherParticipants = (conv.participants || []).filter((p) => p && p._id.toString() !== userId);
      conv.participants = otherParticipants.length > 0 ? otherParticipants : conv.participants;
      return conv;
    });

    res.status(200).json(filteredConversations);
  } catch (error) {
    next(error);
  }
};
