import { query, one } from './db.js';

let io = null;

export function setIO(server) {
  io = server;
}

export function emitUser(userId, event, data) {
  if (io) io.to('user:' + userId).emit(event, data);
}

export function broadcast(event, data) {
  if (io) io.emit(event, data);
}

export function emitGroup(groupId, event, data) {
  if (io) io.to('group:' + groupId).emit(event, data);
}

export function emitTrade(conversationId, event, data) {
  if (io) io.to('trade:' + conversationId).emit(event, data);
}

export function emitPrivate(chatId, event, data) {
  if (io) io.to('private:' + chatId).emit(event, data);
}

export function emitBuddy(chatId, event, data) {
  if (io) io.to('buddy:' + chatId).emit(event, data);
}

export async function notify(userId, category, title, content, link, event = 'notification:new') {
  const r = await query(
    'INSERT INTO notifications (user_id,category,title,content,link) VALUES (?,?,?,?,?)',
    [userId, category, title, content, link || '']
  );
  const row = await one('SELECT * FROM notifications WHERE id=?', [r.insertId]);
  emitUser(userId, event, row);
  return row;
}

export async function findSensitive(text) {
  if (!text) return null;
  const words = await query("SELECT word FROM sensitive_words WHERE status='启用'");
  const hit = words.find(w => text.includes(w.word));
  return hit ? hit.word : null;
}
