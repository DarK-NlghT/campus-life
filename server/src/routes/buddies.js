import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, blockSuspended, checkSilence } from '../auth.js';
import { emitBuddy, emitUser, notify, findSensitive } from '../realtime.js';

const router = Router();

function pairOf(a, b) {
  const x = Number(a), y = Number(b);
  return x < y ? [x, y] : [y, x];
}

async function loadChat(id, userId) {
  const c = await one('SELECT * FROM buddy_chats WHERE id=?', [id]);
  if (!c || (c.user_a !== userId && c.user_b !== userId)) return null;
  return c;
}

// 发起联系历史搭子的请求（需对方同意后才会建聊天）
router.post('/request', auth, blockSuspended, async (req, res) => {
  const targetId = Number((req.body || {}).targetId);
  if (!targetId || targetId === req.user.id) return res.status(400).json({ message: '请选择要联系的搭子' });
  const target = await one('SELECT id,name FROM users WHERE id=?', [targetId]);
  if (!target) return res.status(404).json({ message: '用户不存在' });

  const [a, b] = pairOf(req.user.id, targetId);
  const existChat = await one('SELECT id FROM buddy_chats WHERE user_a=? AND user_b=?', [a, b]);
  if (existChat) return res.json({ chatId: existChat.id, already: true });

  // 对方也向我发起过请求 → 视为双方同意，直接建立聊天
  const reverse = await one(
    'SELECT * FROM buddy_requests WHERE requester_id=? AND target_id=?', [targetId, req.user.id]
  );
  if (reverse && reverse.status === '待同意') {
    await query("UPDATE buddy_requests SET status='已同意',responded_at=NOW() WHERE id=?", [reverse.id]);
    const ins = await query('INSERT INTO buddy_chats (user_a,user_b) VALUES (?,?)', [a, b]);
    await notify(targetId, '搭子', `${req.user.name} 已同意与你联系`, '现在可以在「消息 · 历史搭子」中开始聊天。', '#/messages');
    return res.json({ chatId: ins.insertId });
  }

  const row = await one('SELECT * FROM buddy_requests WHERE requester_id=? AND target_id=?', [req.user.id, targetId]);
  if (row) {
    if (row.status === '待同意') return res.json({ pending: true });
    await query("UPDATE buddy_requests SET status='待同意',created_at=NOW(),responded_at=NULL WHERE id=?", [row.id]);
  } else {
    await query('INSERT INTO buddy_requests (requester_id,target_id) VALUES (?,?)', [req.user.id, targetId]);
  }
  await notify(targetId, '搭子', `${req.user.name} 请求联系你`,
    '对方希望在历史搭子中与你聊天，是否同意？', '#/messages');
  res.json({ pending: true });
});

// 我收到 / 我发出的联系请求
router.get('/requests', auth, async (req, res) => {
  const incoming = await query(
    `SELECT r.*, u.name, u.college, u.account, u.avatar
     FROM buddy_requests r JOIN users u ON u.id=r.requester_id
     WHERE r.target_id=? ORDER BY r.status='待同意' DESC, r.id DESC`, [req.user.id]
  );
  const outgoing = await query(
    `SELECT r.*, u.name, u.college, u.account, u.avatar
     FROM buddy_requests r JOIN users u ON u.id=r.target_id
     WHERE r.requester_id=? ORDER BY r.id DESC`, [req.user.id]
  );
  res.json({ incoming, outgoing });
});

router.post('/requests/:id/decision', auth, async (req, res) => {
  const id = Number(req.params.id);
  const action = (req.body || {}).action === 'reject' ? 'reject' : 'approve';
  const r = await one('SELECT * FROM buddy_requests WHERE id=?', [id]);
  if (!r) return res.status(404).json({ message: '请求不存在' });
  if (r.target_id !== req.user.id) return res.status(403).json({ message: '只有被请求人可以处理' });
  if (r.status !== '待同意') return res.status(400).json({ message: '该请求已处理' });

  if (action === 'reject') {
    await query("UPDATE buddy_requests SET status='已拒绝',responded_at=NOW() WHERE id=?", [id]);
    await notify(r.requester_id, '搭子', `${req.user.name} 暂未同意你的联系请求`, '你可以在历史搭子中查看其他同学。', '#/my/buddies');
    return res.json({ ok: true });
  }
  await query("UPDATE buddy_requests SET status='已同意',responded_at=NOW() WHERE id=?", [id]);
  const [a, b] = pairOf(r.requester_id, r.target_id);
  let chat = await one('SELECT * FROM buddy_chats WHERE user_a=? AND user_b=?', [a, b]);
  if (!chat) {
    const ins = await query('INSERT INTO buddy_chats (user_a,user_b) VALUES (?,?)', [a, b]);
    chat = { id: ins.insertId };
  }
  await notify(r.requester_id, '搭子', `${req.user.name} 已同意与你联系`, '现在可以在「消息 · 历史搭子」中开始聊天。', '#/messages');
  res.json({ ok: true, chatId: chat.id });
});

// 我的历史搭子会话列表
router.get('/chats', auth, async (req, res) => {
  const rows = await query(
    `SELECT c.*, CASE WHEN c.user_a=? THEN c.user_b ELSE c.user_a END AS peer_id
     FROM buddy_chats c WHERE c.user_a=? OR c.user_b=? ORDER BY c.id DESC`,
    [req.user.id, req.user.id, req.user.id]
  );
  const out = [];
  for (const c of rows) {
    const peer = await one('SELECT id,name,college,avatar FROM users WHERE id=?', [c.peer_id]);
    const last = await one(
      `SELECT bm.*, u.name AS user_name FROM buddy_messages bm JOIN users u ON u.id=bm.user_id
       WHERE bm.chat_id=? ORDER BY bm.id DESC LIMIT 1`, [c.id]
    );
    out.push({
      id: c.id,
      peer,
      lastMessage: last ? { content: last.content, user: last.user_name, time: last.created_at } : null
    });
  }
  res.json(out);
});

router.get('/chats/:id', auth, async (req, res) => {
  const c = await loadChat(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '会话不存在或无权访问' });
  const peerId = c.user_a === req.user.id ? c.user_b : c.user_a;
  const peer = await one('SELECT id,name,college,avatar FROM users WHERE id=?', [peerId]);
  const msgs = await query(
    `SELECT bm.*, u.name FROM buddy_messages bm JOIN users u ON u.id=bm.user_id
     WHERE bm.chat_id=? ORDER BY bm.id ASC LIMIT 300`, [c.id]
  );
  res.json({
    id: c.id,
    peer,
    messages: msgs.map(m => ({
      id: m.id, userId: m.user_id, userName: m.name,
      content: m.recalled ? '消息已撤回' : m.content, recalled: !!m.recalled,
      createdAt: m.created_at, mine: m.user_id === req.user.id
    }))
  });
});

router.post('/chats/:id/messages', auth, checkSilence, async (req, res) => {
  const c = await loadChat(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '会话不存在或无权访问' });
  const content = String((req.body || {}).content || '').trim().slice(0, 500);
  if (!content) return res.status(400).json({ message: '消息不能为空' });
  const hit = await findSensitive(content);
  if (hit) return res.status(400).json({ message: '消息包含敏感词「' + hit + '」' });
  const r = await query('INSERT INTO buddy_messages (chat_id,user_id,content) VALUES (?,?,?)',
    [c.id, req.user.id, content]);
  const payload = {
    id: r.insertId, chat_id: c.id, user_id: req.user.id, user_name: req.user.name,
    content, created_at: new Date().toISOString()
  };
  emitBuddy(c.id, 'buddy:new', payload);
  const peerId = c.user_a === req.user.id ? c.user_b : c.user_a;
  emitUser(peerId, 'message:new', { kind: 'buddy', chatId: c.id, fromName: req.user.name, content });
  res.json(payload);
});

export default router;
