import { verify } from './auth.js';
import { query, one } from './db.js';
import { setIO, emitGroup, emitTrade, emitPrivate, emitBuddy, emitUser, findSensitive } from './realtime.js';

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
        // 邀约已完成/已取消 → 群聊归档，只读
        const gInv = await one(
          'SELECT i.status AS invite_status FROM buddy_groups g LEFT JOIN invites i ON i.id=g.invite_id WHERE g.id=?', [gid]
        );
        if (gInv && ['已完成', '已取消'].includes(gInv.invite_status)) {
          if (typeof ack === 'function') ack({ error: '本次邀约已结束，群聊已归档，只能查看历史消息' });
          return;
        }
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
      if (!msg) { if (typeof ack === 'function') ack({ error: '消息不存在' }); return; }
      if (msg.user_id !== user.id) { if (typeof ack === 'function') ack({ error: '只能撤回自己发送的消息' }); return; }
      if (msg.recalled) { if (typeof ack === 'function') ack({ error: '消息已撤回' }); return; }
      const fresh = await one('SELECT id FROM group_messages WHERE id=? AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)', [messageId]);
      if (!fresh) { if (typeof ack === 'function') ack({ error: '发出超过 2 分钟，无法撤回' }); return; }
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

    socket.on('trade:recall', async ({ conversationId, messageId }, ack) => {
      const msg = await one('SELECT * FROM trade_messages WHERE id=? AND conversation_id=?', [messageId, conversationId]);
      if (!msg) { if (typeof ack === 'function') ack({ error: '消息不存在' }); return; }
      if (msg.user_id !== user.id) { if (typeof ack === 'function') ack({ error: '只能撤回自己发送的消息' }); return; }
      if (msg.recalled) { if (typeof ack === 'function') ack({ error: '消息已撤回' }); return; }
      const fresh = await one('SELECT id FROM trade_messages WHERE id=? AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)', [messageId]);
      if (!fresh) { if (typeof ack === 'function') ack({ error: '发出超过 2 分钟，无法撤回' }); return; }
      await query('UPDATE trade_messages SET recalled=1 WHERE id=?', [messageId]);
      emitTrade(Number(conversationId), 'trade:update', { id: messageId, conversation_id: Number(conversationId), recalled: true, content: '消息已撤回' });
      if (typeof ack === 'function') ack({ ok: true });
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
      const c = await one(
        `SELECT tc.*, p.status AS product_status FROM trade_conversations tc
         LEFT JOIN products p ON p.id=tc.product_id WHERE tc.id=?`, [conversationId]
      );
      if (!c || (c.buyer_id !== user.id && c.seller_id !== user.id)) return;
      const doneOrder = await one(
        "SELECT id FROM orders WHERE product_id=? AND buyer_id=? AND status='已完成' LIMIT 1",
        [c.product_id, c.buyer_id]
      );
      if (doneOrder || c.product_status === '已下架') {
        if (typeof ack === 'function') ack({ error: '本次交易已结束，聊天已归档，只能查看历史消息' });
        return;
      }
      const hit = await findSensitive(text);
      if (hit) {
        if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
        return;
      }
      const r = await query('INSERT INTO trade_messages (conversation_id,user_id,content) VALUES (?,?,?)',
        [c.id, user.id, text]);
      const payload = {
        id: r.insertId, conversation_id: c.id, user_id: user.id, user_name: user.name,
        content: text, recalled: false, created_at: new Date().toISOString()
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

    socket.on('private:recall', async ({ chatId, messageId }, ack) => {
      const msg = await one('SELECT * FROM private_messages WHERE id=? AND chat_id=?', [messageId, chatId]);
      if (!msg) { if (typeof ack === 'function') ack({ error: '消息不存在' }); return; }
      if (msg.user_id !== user.id) { if (typeof ack === 'function') ack({ error: '只能撤回自己发送的消息' }); return; }
      if (msg.recalled) { if (typeof ack === 'function') ack({ error: '消息已撤回' }); return; }
      const fresh = await one('SELECT id FROM private_messages WHERE id=? AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)', [messageId]);
      if (!fresh) { if (typeof ack === 'function') ack({ error: '发出超过 2 分钟，无法撤回' }); return; }
      await query('UPDATE private_messages SET recalled=1 WHERE id=?', [messageId]);
      emitPrivate(Number(chatId), 'private:update', { id: messageId, chat_id: Number(chatId), recalled: true, content: '消息已撤回' });
      if (typeof ack === 'function') ack({ ok: true });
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
      const c = await one(
        `SELECT pc.*, i.status AS invite_status FROM private_chats pc
         LEFT JOIN invites i ON i.id=pc.invite_id WHERE pc.id=?`, [chatId]
      );
      if (!c || (c.owner_id !== user.id && c.partner_id !== user.id)) return;
      if (['已完成', '已取消'].includes(c.invite_status)) {
        if (typeof ack === 'function') ack({ error: '本次邀约已结束，聊天已归档，只能查看历史消息' });
        return;
      }
      const hit = await findSensitive(text);
      if (hit) {
        if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
        return;
      }
      const r = await query('INSERT INTO private_messages (chat_id,user_id,content) VALUES (?,?,?)',
        [c.id, user.id, text]);
      const payload = {
        id: r.insertId, chat_id: c.id, user_id: user.id, user_name: user.name,
        content: text, recalled: false, created_at: new Date().toISOString()
      };
      emitPrivate(c.id, 'private:new', payload);
      const peerId = c.owner_id === user.id ? c.partner_id : c.owner_id;
      emitUser(peerId, 'message:new', {
        kind: 'private', chatId: c.id, fromName: user.name, content: text
      });
      if (typeof ack === 'function') ack({ ok: true, message: payload });
    });

    // ===== 历史搭子聊天 =====
    socket.on('buddy:join', async ({ chatId }) => {
      const c = await one('SELECT * FROM buddy_chats WHERE id=?', [chatId]);
      if (c && (c.user_a === user.id || c.user_b === user.id)) socket.join('buddy:' + chatId);
    });

    socket.on('buddy:leave', ({ chatId }) => {
      socket.leave('buddy:' + chatId);
    });

    socket.on('buddy:recall', async ({ chatId, messageId }, ack) => {
      const msg = await one('SELECT * FROM buddy_messages WHERE id=? AND chat_id=?', [messageId, chatId]);
      if (!msg) { if (typeof ack === 'function') ack({ error: '消息不存在' }); return; }
      if (msg.user_id !== user.id) { if (typeof ack === 'function') ack({ error: '只能撤回自己发送的消息' }); return; }
      if (msg.recalled) { if (typeof ack === 'function') ack({ error: '消息已撤回' }); return; }
      const fresh = await one('SELECT id FROM buddy_messages WHERE id=? AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)', [messageId]);
      if (!fresh) { if (typeof ack === 'function') ack({ error: '发出超过 2 分钟，无法撤回' }); return; }
      await query('UPDATE buddy_messages SET recalled=1 WHERE id=?', [messageId]);
      emitBuddy(Number(chatId), 'buddy:update', { id: messageId, chat_id: Number(chatId), recalled: true, content: '消息已撤回' });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('buddy:send', async ({ chatId, content }, ack) => {
      try {
        const fresh = await one('SELECT status FROM users WHERE id=?', [user.id]);
        if (fresh?.status === '临时禁用') {
          if (typeof ack === 'function') ack({ error: '你的账号已被禁言，暂时无法发送消息' });
          return;
        }
        const text = String(content || '').trim().slice(0, 500);
        if (!text) return;
        const c = await one('SELECT * FROM buddy_chats WHERE id=?', [chatId]);
        if (!c || (c.user_a !== user.id && c.user_b !== user.id)) return;
        const hit = await findSensitive(text);
        if (hit) {
          if (typeof ack === 'function') ack({ error: '消息包含敏感词「' + hit + '」' });
          return;
        }
        const r = await query('INSERT INTO buddy_messages (chat_id,user_id,content) VALUES (?,?,?)',
          [c.id, user.id, text]);
        const payload = {
          id: r.insertId, chat_id: c.id, user_id: user.id, user_name: user.name,
          content: text, recalled: false, created_at: new Date().toISOString()
        };
        emitBuddy(c.id, 'buddy:new', payload);
        const peerId = c.user_a === user.id ? c.user_b : c.user_a;
        emitUser(peerId, 'message:new', {
          kind: 'buddy', chatId: c.id, fromName: user.name, content: text
        });
        if (typeof ack === 'function') ack({ ok: true, message: payload });
      } catch {
        if (typeof ack === 'function') ack({ error: '发送失败' });
      }
    });

    socket.on('disconnect', () => {});
  });
}
