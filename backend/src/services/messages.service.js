import { Conversation, Message, User, Order } from '../models/index.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import {hasPermission} from '../utils/permissions.js';
import { cleanText, isAdmin } from '../utils/security.js';
import { inspectMessageForScamAsync } from './ai-guardian-realtime.service.js';

export async function getConversation(id, user, adminRead = false) {
  const conv = await Conversation.findById(id);
  if (!conv) throw new ApiError('Conversation not found', 404);
  if (!(adminRead && hasPermission(user,'conversations')) && ![conv.participant_1_id, conv.participant_2_id].includes(user?.id)) throw new ApiError('Conversation access denied', 403);
  return conv;
}
export async function startConversation(user, { userId, orderId }) {
  if (!userId || userId === user.id) throw new ApiError('Select another user', 400);
  const other = await User.findById(userId);
  if (!other || other.is_suspended) throw new ApiError('Recipient unavailable', 404);
  if (orderId) {
    const order = await Order.findById(orderId);
    if (!order || ![order.buyer_id,order.seller_id].includes(user.id) || ![order.buyer_id,order.seller_id].includes(userId)) throw new ApiError('Invalid order conversation', 403);
  }
  const pair_key = [user.id, userId].sort().join(':');
  const legacy = await Conversation.findOne({ $or: [{ participant_1_id: user.id, participant_2_id: userId }, { participant_1_id: userId, participant_2_id: user.id }] });
  if (legacy) return formatDoc(legacy);
  return formatDoc(await Conversation.findOneAndUpdate({ pair_key }, { $setOnInsert: { pair_key, participant_1_id: user.id, participant_2_id: userId, order_id: orderId, last_message_at: new Date() } }, { upsert: true, new: true, runValidators: true }));
}
export async function sendMessage(user, data) {
  const live = await User.findById(user.id);
  if (!live || live.is_suspended) throw new ApiError('Account unavailable', 403);
  const conv = await getConversation(data.conversation_id, user);
  const receiver_id = conv.participant_1_id === user.id ? conv.participant_2_id : conv.participant_1_id;
  const recipient = await User.findById(receiver_id);
  if (!recipient || recipient.is_suspended) throw new ApiError('Recipient unavailable', 403);
  if (!['text','file','image','voice'].includes(data.type || 'text')) throw new ApiError('Invalid message type', 400);
  const content = cleanText(data.content);
  const message = await Message.create({ conversation_id: String(conv._id), sender_id: user.id, receiver_id, content, type: data.type || 'text' });
  await Conversation.findByIdAndUpdate(conv._id, { $set: { last_message: content.slice(0,500), last_message_at: new Date() }, $inc: { [conv.participant_1_id === user.id ? 'unread_count_2' : 'unread_count_1']: 1 } });
  // Asynchronous advisory scam/circumvention monitor — preserves evidence for human review, never auto-bans
  setImmediate(() => {
    inspectMessageForScamAsync({ message, conversation: conv, sender: user }).catch(() => {});
  });
  return formatDoc(message);
}
