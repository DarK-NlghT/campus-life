import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, checkSilence, blockSuspended } from '../auth.js';
import { emitTrade, emitUser, notify, findSensitive } from '../realtime.js';

const router = Router();

async function loadConvo(id, userId) {
  const c = await one(
    `SELECT c.*, p.title, p.price, p.status AS product_status, p.pickup,
      b.name AS buyer_name, s.name AS seller_name
     FROM trade_conversations c JOIN products p ON p.id=c.product_id
     JOIN users b ON b.id=c.buyer_id JOIN users s ON s.id=c.seller_id
     WHERE c.id=?`, [id]
  );
  if (!c) return null;
  if (c.buyer_id !== userId && c.seller_id !== userId) return null;
  return c;
}

router.get('/list', auth, async (req, res) => {
  const rows = await query(
    `SELECT c.*, p.title, p.price, p.status AS product_status,
      b.name AS buyer_name, s.name AS seller_name
     FROM trade_conversations c JOIN products p ON p.id=c.product_id
     JOIN users b ON b.id=c.buyer_id JOIN users s ON s.id=c.seller_id
     WHERE c.buyer_id=? OR c.seller_id=? ORDER BY c.id DESC`, [req.user.id, req.user.id]
  );
  if (!rows.length) return res.json([]);
  const ids = rows.map(r => r.id);
  const msgs = await query(
    `SELECT tm.*, u.name FROM trade_messages tm JOIN users u ON u.id=tm.user_id
     WHERE tm.conversation_id IN (${ids.map(() => '?').join(',')}) ORDER BY tm.id DESC`, ids
  );
  const last = {};
  msgs.forEach(m => { if (!last[m.conversation_id]) last[m.conversation_id] = m; });
  res.json(rows.map(c => ({
    id: c.id,
    productId: c.product_id,
    title: c.title,
    price: Number(c.price),
    productStatus: c.product_status,
    peerName: c.buyer_id === req.user.id ? c.seller_name : c.buyer_name,
    role: c.buyer_id === req.user.id ? 'buyer' : 'seller',
    lastMessage: last[c.id] ? { content: last[c.id].content, time: last[c.id].created_at, user: last[c.id].name } : null
  })));
});

router.post('/start', auth, blockSuspended, async (req, res) => {
  const pid = Number((req.body || {}).productId);
  const p = await one('SELECT * FROM products WHERE id=?', [pid]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.seller_id === req.user.id) return res.status(400).json({ message: '这是你发布的商品，无需联系自己' });
  const exist = await one('SELECT * FROM trade_conversations WHERE product_id=? AND buyer_id=?', [pid, req.user.id]);
  if (exist) return res.json({ id: exist.id });
  const r = await query(
    'INSERT INTO trade_conversations (product_id,buyer_id,seller_id) VALUES (?,?,?)',
    [pid, req.user.id, p.seller_id]
  );
  await query('INSERT INTO trade_messages (conversation_id,user_id,content) VALUES (?,?,?)',
    [r.insertId, req.user.id, '你好，我想咨询这件商品。']);
  res.json({ id: r.insertId });
});

// 交易结束（买家确认收货 / 商品被下架）后聊天归档只读
async function isTradeClosed(c) {
  if (c.product_status === '已下架') return true;
  const done = await one(
    "SELECT id FROM orders WHERE product_id=? AND buyer_id=? AND status='已完成' LIMIT 1",
    [c.product_id, c.buyer_id]
  );
  return !!done;
}

router.get('/:id', auth, async (req, res) => {
  const c = await loadConvo(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '会话不存在' });
  const msgs = await query(
    `SELECT tm.*, u.name FROM trade_messages tm JOIN users u ON u.id=tm.user_id
     WHERE tm.conversation_id=? ORDER BY tm.id ASC`, [c.id]
  );
  res.json({
    id: c.id,
    productId: c.product_id,
    title: c.title,
    price: Number(c.price),
    productStatus: c.product_status,
    pickup: c.pickup,
    closed: await isTradeClosed(c),
    peerName: c.buyer_id === req.user.id ? c.seller_name : c.buyer_name,
    role: c.buyer_id === req.user.id ? 'buyer' : 'seller',
    messages: msgs.map(m => ({
      id: m.id, userId: m.user_id, userName: m.name,
      content: m.recalled ? '消息已撤回' : m.content, recalled: !!m.recalled,
      createdAt: m.created_at, mine: m.user_id === req.user.id
    }))
  });
});

router.post('/:id/messages', auth, checkSilence, async (req, res) => {
  const c = await loadConvo(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '会话不存在' });
  if (await isTradeClosed(c)) {
    return res.status(403).json({ message: '本次交易已结束，聊天已归档，只能查看历史消息' });
  }
  const content = String((req.body || {}).content || '').trim().slice(0, 500);
  if (!content) return res.status(400).json({ message: '消息不能为空' });
  const hit = await findSensitive(content);
  if (hit) return res.status(400).json({ message: '消息包含敏感词「' + hit + '」' });
  const r = await query('INSERT INTO trade_messages (conversation_id,user_id,content) VALUES (?,?,?)',
    [c.id, req.user.id, content]);
  const payload = {
    id: r.insertId, conversation_id: c.id, user_id: req.user.id, user_name: req.user.name,
    content, created_at: new Date().toISOString()
  };
  emitTrade(c.id, 'trade:new', payload);
  const peerId = c.buyer_id === req.user.id ? c.seller_id : c.buyer_id;
  emitUser(peerId, 'message:new', {
    kind: 'trade', conversationId: c.id, title: c.title, fromName: req.user.name, content
  });
  res.json(payload);
});

router.post('/:id/price', auth, async (req, res) => {
  const c = await loadConvo(Number(req.params.id), req.user.id);
  if (!c) return res.status(404).json({ message: '会话不存在' });
  if (c.seller_id !== req.user.id) return res.status(403).json({ message: '只有卖家可以改价' });
  if (c.product_status !== '在售') return res.status(400).json({ message: '商品已不在售' });
  const price = Number((req.body || {}).price);
  if (isNaN(price) || price < 0) return res.status(400).json({ message: '请输入有效价格' });
  await query('UPDATE products SET price=? WHERE id=?', [price, c.product_id]);
  const text = `卖家已将价格调整为 ¥${price.toFixed(2)}`;
  await query('INSERT INTO trade_messages (conversation_id,user_id,content) VALUES (?,?,?)', [c.id, req.user.id, text]);
  const payload = {
    id: 0, conversation_id: c.id, user_id: req.user.id, user_name: req.user.name,
    content: text, created_at: new Date().toISOString(), system: true
  };
  emitTrade(c.id, 'trade:new', payload);
  await notify(c.buyer_id, '交易', `卖家调整了「${c.title}」的价格`, text, `#/trade/${c.id}`);
  res.json({ ok: true, price });
});

router.post('/orders/:id/confirm', auth, async (req, res) => {
  const o = await one('SELECT * FROM orders WHERE id=?', [Number(req.params.id)]);
  if (!o) return res.status(404).json({ message: '订单不存在' });
  if (o.buyer_id !== req.user.id) return res.status(403).json({ message: '只有买家可以确认收货' });
  await query("UPDATE orders SET status='已完成' WHERE id=?", [o.id]);
  await notify(o.seller_id, '交易', '买家已确认收货', '本次交易已完成。', '#/my/trade');
  res.json({ ok: true });
});

export default router;
