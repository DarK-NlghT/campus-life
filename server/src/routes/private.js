import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, checkSilence } from '../auth.js';
import { emitPrivate, emitUser, findSensitive } from '../realtime.js';

const router = Router();

async function loadChat(id, userId) {
  const c = await one(
    `SELECT c.*, i.title AS invite_title, i.place, i.start_time, i.status AS invite_status
     FROM private_chats c JOIN invites i ON i.id=c.invite_id WHERE c.id=?`, [id]
  );
  if (!c) return null;
  if (c.owner_id !== userId && c.partner_id !== userId) return null;
  return c;
}

router.get('/list', auth, async (req, res) => {
  const rows = await query(
    `SELECT c.*, i.title AS invite_title, i.place, i.start_time, i.status AS invite_status,
      o.name AS owner_name, o.avatar AS owner_avatar, p.name AS partner_name, p.avatar AS partner_avatar
     FROM private_chats c JOIN invites i ON i.id=c.invite_id
     JOIN users o ON o.id=c.owner_id JOIN users p ON p.id=c.partner_id
     WHERE c.owner_id=? OR c.partner_id=? ORDER BY c.id DESC`, [req.user.id, req.user.id]
  );
  if (!rows.length) return res.json([]);
  const ids = rows.map(r => r.id);
  const msgs = await query(
    `SELECT pm.*, u.name FROM private_messages pm JOIN users u ON u.id=pm.user_id
     WHERE pm.chat_id IN (${ids.map(() => '?').join(',')}) ORDER BY pm.id DESC`, ids
  );
  const last = {};
  msgs.forEach(m => { if (!last[m.chat_id]) last[m.chat_id] = m; });
  res.json(rows.map(c => ({
    id: c.id,
    inviteId: c.invite_id,
    title: c.invite_title,
    place: c.place,
    startTime: c.start_time,
    inviteStatus: c.invite_status,
    peerName: c.owner_id === req.user.id ? c.partner_name : c.owner_name,
    peerId: c.owner_id === req.user.id ? c.partner_id : c.owner_id,
    peerAvatar: c.owner_id === req.user.id ? (c.partner_avatar || null) : (c.owner_avatar || null),
    role: c.owner_id === req.user.id ? 'owner' : 'partner',
    lastMessage: last[c.id]
      ? { content: last[c.id].content, time: last[c.id].created_at, user: last[c.id].name }
      : null
  })));
});

router.get('/:id', auth, async (req, res) => {
  const c = await loadChat(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '私聊不存在或无权访问' });
  const peerId = c.owner_id === req.user.id ? c.partner_id : c.owner_id;
  const peer = await one('SELECT id,name,college FROM users WHERE id=?', [peerId]);
  const msgs = await query(
    `SELECT pm.*, u.name FROM private_messages pm JOIN users u ON u.id=pm.user_id
     WHERE pm.chat_id=? ORDER BY pm.id ASC LIMIT 300`, [c.id]
  );
  res.json({
    id: c.id,
    inviteId: c.invite_id,
    title: c.invite_title,
    place: c.place,
    startTime: c.start_time,
    inviteStatus: c.invite_status,
    peer,
    messages: msgs.map(m => ({
      id: m.id,
      userId: m.user_id,
      userName: m.name,
      content: m.recalled ? '消息已撤回' : m.content,
      recalled: !!m.recalled,
      createdAt: m.created_at,
      mine: m.user_id === req.user.id
    }))
  });
});

router.post('/:id/messages', auth, checkSilence, async (req, res) => {
  const c = await loadChat(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '私聊不存在或无权访问' });
  if (['已完成', '已取消'].includes(c.invite_status)) {
    return res.status(403).json({ message: '本次邀约已结束，聊天已归档，只能查看历史消息' });
  }
  const content = String((req.body || {}).content || '').trim().slice(0, 500);
  if (!content) return res.status(400).json({ message: '消息不能为空' });
  const hit = await findSensitive(content);
  if (hit) return res.status(400).json({ message: '消息包含敏感词「' + hit + '」' });
  const r = await query('INSERT INTO private_messages (chat_id,user_id,content) VALUES (?,?,?)',
    [c.id, req.user.id, content]);
  const payload = {
    id: r.insertId, chat_id: c.id, user_id: req.user.id, user_name: req.user.name,
    content, created_at: new Date().toISOString()
  };
  emitPrivate(c.id, 'private:new', payload);
  const peerId = c.owner_id === req.user.id ? c.partner_id : c.owner_id;
  emitUser(peerId, 'message:new', {
    kind: 'private', chatId: c.id, fromName: req.user.name, content
  });
  res.json(payload);
});

export default router;
