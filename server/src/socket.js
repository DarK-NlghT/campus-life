import { verify } from './auth.js';
import { query, one } from './db.js';
import { setIO, emitGroup, emitTrade, emitPrivate, emitUser, findSensitive } from './realtime.js';

export function initSocket(io) {
  setIO(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('未登录'));
      const payload = verify(token);
      const user = await one('SELECT * FROM users WHERE id=?', [payload.id]);
      if (!user) return next(new Error('账号不存在'));
      if (user.status === '永久封号') return next(new Error('账号已被封禁'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('登录状态失效'));
    }
  });

  io.on('connection', socket => {
    const user = socket.data.user;
    socket.join('user:' + user.id);

    socket.on('group:join', async ({ groupId }) => {
      const member = await one('SELECT id FROM group_members WHERE group_id=? AND user_id=?', [groupId, user.id]);
      if (member) socket.join('group:' + groupId);
    });

    socket.on('group:leave', ({ groupId }) => {
      socket.leave('group:' + groupId);
    });

    socket.on('group:send', async ({ groupId, content }, ack) => {
      try {
        // 禁言检查
        const fresh = await one('SELECT status FROM users WHERE id=?', [user.id]);
        if (fresh?.status === '临时禁用') {
          if (typeof ack === 'function') ack({ error: '你的账号已被禁言，暂时无法发送消息' });
          return;
        }
        const gid = Number(groupId);
        const text = String(content || '').trim().slice(0, 1000);
        if (!text) return;
        const member = await one('SELECT id FROM group_members WHERE group_id=? AND user_id=?', [gid, user.id]);
        if (!member) return;
        const hit = await findSensitive(text);
        if (hit) {
          if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
          return;
        }
        const r = await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
          [gid, user.id, text]);
        const payload = {
          id: r.insertId, group_id: gid, user_id: user.id, user_name: user.name,
          content: text, recalled: false, created_at: new Date().toISOString()
        };
        emitGroup(gid, 'group:new', payload);
        // 给群内其他成员推送消息提醒
        try {
          const gRow = await one('SELECT name FROM buddy_groups WHERE id=?', [gid]);
          const others = await query(
            'SELECT user_id FROM group_members WHERE group_id=? AND user_id<>?', [gid, user.id]
          );
          for (const m of others) {
            emitUser(m.user_id, 'message:new', {
              kind: 'group', groupId: gid, groupName: gRow ? gRow.name : '搭子群聊',
              fromName: user.name, content: text
            });
          }
        } catch { /* ignore */ }
        if (typeof ack === 'function') ack({ ok: true, message: payload });
      } catch (e) {
        if (typeof ack === 'function') ack({ error: '发送失败' });
      }
    });

    socket.on('group:recall', async ({ groupId, messageId }, ack) => {
      const msg = await one('SELECT * FROM group_messages WHERE id=? AND group_id=?', [messageId, groupId]);
      if (!msg || msg.user_id !== user.id) {
        if (typeof ack === 'function') ack({ error: '只能撤回自己发送的消息' });
        return;
      }
      await query('UPDATE group_messages SET recalled=1 WHERE id=?', [messageId]);
      emitGroup(Number(groupId), 'group:update', { id: messageId, group_id: Number(groupId), recalled: true, content: '消息已撤回' });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('trade:join', async ({ conversationId }) => {
      const c = await one('SELECT * FROM trade_conversations WHERE id=?', [conversationId]);
      if (c && (c.buyer_id === user.id || c.seller_id === user.id)) {
        socket.join('trade:' + conversationId);
      }
    });

    socket.on('trade:leave', ({ conversationId }) => {
      socket.leave('trade:' + conversationId);
    });

    socket.on('trade:send', async ({ conversationId, content }, ack) => {
      // 禁言检查
      const fresh = await one('SELECT status FROM users WHERE id=?', [user.id]);
      if (fresh?.status === '临时禁用') {
        if (typeof ack === 'function') ack({ error: '你的账号已被禁言，暂时无法发送消息' });
        return;
      }
      const text = String(content || '').trim().slice(0, 500);
      if (!text) return;
      const c = await one('SELECT * FROM trade_conversations WHERE id=?', [conversationId]);
      if (!c || (c.buyer_id !== user.id && c.seller_id !== user.id)) return;
      const hit = await findSensitive(text);
      if (hit) {
        if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
        return;
      }
      const r = await query('INSERT INTO trade_messages (conversation_id,user_id,content) VALUES (?,?,?)',
        [c.id, user.id, text]);
      const payload = {
        id: r.insertId, conversation_id: c.id, user_id: user.id, user_name: user.name,
        content: text, created_at: new Date().toISOString()
      };
      emitTrade(c.id, 'trade:new', payload);
      const peerId = c.buyer_id === user.id ? c.seller_id : c.buyer_id;
      emitUser(peerId, 'message:new', {
        kind: 'trade', conversationId: c.id, fromName: user.name, content: text
      });
      if (typeof ack === 'function') ack({ ok: true, message: payload });
    });

    socket.on('private:join', async ({ chatId }) => {
      const c = await one('SELECT * FROM private_chats WHERE id=?', [chatId]);
      if (c && (c.owner_id === user.id || c.partner_id === user.id)) {
        socket.join('private:' + chatId);
      }
    });

    socket.on('private:leave', ({ chatId }) => {
      socket.leave('private:' + chatId);
    });

    socket.on('private:send', async ({ chatId, content }, ack) => {
      // 禁言检查
      const fresh = await one('SELECT status FROM users WHERE id=?', [user.id]);
      if (fresh?.status === '临时禁用') {
        if (typeof ack === 'function') ack({ error: '你的账号已被禁言，暂时无法发送消息' });
        return;
      }
      const text = String(content || '').trim().slice(0, 500);
      if (!text) return;
      const c = await one('SELECT * FROM private_chats WHERE id=?', [chatId]);
      if (!c || (c.owner_id !== user.id && c.partner_id !== user.id)) return;
      const hit = await findSensitive(text);
      if (hit) {
        if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
        return;
      }
      const r = await query('INSERT INTO private_messages (chat_id,user_id,content) VALUES (?,?,?)',
        [c.id, user.id, text]);
      const payload = {
        id: r.insertId, chat_id: c.id, user_id: user.id, user_name: user.name,
        content: text, created_at: new Date().toISOString()
      };
      emitPrivate(c.id, 'private:new', payload);
      const peerId = c.owner_id === user.id ? c.partner_id : c.owner_id;
      emitUser(peerId, 'message:new', {
        kind: 'private', chatId: c.id, fromName: user.name, content: text
      });
      if (typeof ack === 'function') ack({ ok: true, message: payload });
    });

    socket.on('disconnect', () => {});
  });
}
