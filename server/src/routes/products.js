import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, blockSuspended } from '../auth.js';
import { notify, findSensitive } from '../realtime.js';

const router = Router();

async function attachExtras(list, userId, firstOnly = false) {
  if (!list.length) return list;
  const ids = list.map(p => p.id);
  const marks = ids.map(() => '?').join(',');
  const imgs = firstOnly
    ? await query(
        `SELECT product_id,path FROM (
           SELECT product_id,path,ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY sort,id) rn
           FROM product_images WHERE product_id IN (${marks})
         ) x WHERE rn=1`, ids
      )
    : await query(
        `SELECT product_id,path FROM product_images WHERE product_id IN (${marks}) ORDER BY sort,id`, ids
      );
  const favs = await query(
    `SELECT product_id FROM favorites WHERE user_id=? AND product_id IN (${ids.map(() => '?').join(',')})`,
    [userId, ...ids]
  );
  const qcount = await query(
    `SELECT product_id,COUNT(*) n FROM product_questions WHERE product_id IN (${ids.map(() => '?').join(',')}) GROUP BY product_id`, ids
  );
  const imgMap = {}, qMap = {}, favSet = new Set(favs.map(f => f.product_id));
  imgs.forEach(i => (imgMap[i.product_id] = imgMap[i.product_id] || []).push(i.path));
  qcount.forEach(q => (qMap[q.product_id] = q.n));
  return list.map(p => ({
    ...p,
    price: Number(p.price),
    images: imgMap[p.id] || [],
    favored: favSet.has(p.id),
    questionCount: qMap[p.id] || 0
  }));
}

const SELECT_PRODUCT = `SELECT p.*, u.name AS seller_name, u.account AS seller_account
  FROM products p JOIN users u ON u.id=p.seller_id`;

router.get('/', auth, async (req, res) => {
  const { category, kw, sort, onlyOnSale } = req.query;
  const conds = ['p.seller_id<>?', "p.status='在售'"];
  const params = [req.user.id];
  if (category && category !== '全部') { conds.push('p.category=?'); params.push(category); }
  if (kw) { conds.push('(p.title LIKE ? OR p.description LIKE ?)'); params.push(`%${kw}%`, `%${kw}%`); }
  // onlyOnSale 参数已隐含（默认只看在售），保留参数兼容
  const order = sort === 'price' ? 'p.price ASC' : 'p.id DESC';
  const list = await query(`${SELECT_PRODUCT} WHERE ${conds.join(' AND ')} ORDER BY ${order}`, params);
  res.json(await attachExtras(list, req.user.id, true));
});

router.get('/mine', auth, async (req, res) => {
  const list = await query(`${SELECT_PRODUCT} WHERE p.seller_id=? ORDER BY p.id DESC`, [req.user.id]);
  res.json(await attachExtras(list, req.user.id, true));
});

router.get('/favorites', auth, async (req, res) => {
  const list = await query(
    `${SELECT_PRODUCT} JOIN favorites f ON f.product_id=p.id AND f.user_id=? ORDER BY f.created_at DESC`,
    [req.user.id]
  );
  res.json(await attachExtras(list, req.user.id, true));
});

router.get('/orders', auth, async (req, res) => {
  const rows = await query(
    `SELECT o.*, p.title, p.category, u.name AS seller_name FROM orders o
     JOIN products p ON p.id=o.product_id JOIN users u ON u.id=o.seller_id
     WHERE o.buyer_id=? ORDER BY o.id DESC`, [req.user.id]
  );
  res.json(rows.map(r => ({ ...r, price: Number(r.price) })));
});

router.get('/questions/mine', auth, async (req, res) => {
  const rows = await query(
    `SELECT q.*, p.title, p.status AS product_status FROM product_questions q
     JOIN products p ON p.id=q.product_id WHERE q.user_id=? ORDER BY q.id DESC`, [req.user.id]
  );
  res.json(rows);
});

router.get('/categories', auth, async (req, res) => {
  const rows = await query("SELECT name FROM categories WHERE status='启用' ORDER BY sort,id");
  res.json(rows.map(r => r.name));
});

router.get('/:id', auth, async (req, res) => {
  const p = await one(`${SELECT_PRODUCT} WHERE p.id=?`, [Number(req.params.id)]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  const [withExtras] = await attachExtras([p], req.user.id);
  const fav = await one('SELECT 1 AS f FROM favorites WHERE user_id=? AND product_id=?', [req.user.id, p.id]);
  res.json({
    ...withExtras,
    favored: !!fav,
    isMine: p.seller_id === req.user.id,
    questionCount: (await one('SELECT COUNT(*) n FROM product_questions WHERE product_id=?', [p.id])).n
  });
});

router.post('/', auth, blockSuspended, async (req, res) => {
  const { title, category, price, cond, description, pickup, images } = req.body || {};
  const t = String(title || '').trim();
  const pr = Number(price);
  if (!t) return res.status(400).json({ message: '请填写商品名称' });
  if (isNaN(pr) || pr < 0) return res.status(400).json({ message: '请填写有效价格' });
  const desc = String(description || '').trim().slice(0, 500);
  const hit = await findSensitive(t + ' ' + desc);
  if (hit) return res.status(400).json({ message: '内容包含敏感词「' + hit + '」，请修改后再发布' });
  const r = await query(
    `INSERT INTO products (seller_id,title,category,price,cond,description,pickup,status)
     VALUES (?,?,?,?,?,?,?,'在售')`,
    [req.user.id, t, String(category || '其他'), pr, String(cond || '九成新'), desc, String(pickup || '3号驿站')]
  );
  const imgs = Array.isArray(images) ? images.slice(0, 6) : [];
  for (let i = 0; i < imgs.length; i++) {
    await query('INSERT INTO product_images (product_id,path,sort) VALUES (?,?,?)', [r.insertId, imgs[i], i]);
  }
  res.json({ id: r.insertId });
});

router.put('/:id', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const p = await one('SELECT * FROM products WHERE id=?', [id]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.seller_id !== req.user.id) return res.status(403).json({ message: '只能修改自己的商品' });
  const { title, category, price, cond, description, pickup, images } = req.body || {};
  const hit = await findSensitive(String(title || '') + ' ' + String(description || ''));
  if (hit) return res.status(400).json({ message: '内容包含敏感词「' + hit + '」' });
  await query(
    'UPDATE products SET title=?,category=?,price=?,cond=?,description=?,pickup=? WHERE id=?',
    [String(title || p.title).trim(), String(category || p.category), Number(price) || 0,
      String(cond || p.cond), String(description || '').slice(0, 500), String(pickup || p.pickup), id]
  );
  if (Array.isArray(images)) {
    await query('DELETE FROM product_images WHERE product_id=?', [id]);
    for (let i = 0; i < images.slice(0, 6).length; i++) {
      await query('INSERT INTO product_images (product_id,path,sort) VALUES (?,?,?)', [id, images[i], i]);
    }
  }
  res.json({ ok: true });
});

router.post('/:id/off', auth, async (req, res) => {
  const p = await one('SELECT * FROM products WHERE id=?', [Number(req.params.id)]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.seller_id !== req.user.id) return res.status(403).json({ message: '只能操作自己的商品' });
  await query("UPDATE products SET status='已下架' WHERE id=?", [p.id]);
  res.json({ ok: true });
});

router.post('/:id/sold', auth, async (req, res) => {
  const p = await one('SELECT * FROM products WHERE id=?', [Number(req.params.id)]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.seller_id !== req.user.id) return res.status(403).json({ message: '只能操作自己的商品' });
  await query("UPDATE products SET status='已售出' WHERE id=?", [p.id]);
  res.json({ ok: true });
});

router.post('/:id/favorite', auth, async (req, res) => {
  const id = Number(req.params.id);
  const exist = await one('SELECT 1 AS f FROM favorites WHERE user_id=? AND product_id=?', [req.user.id, id]);
  if (exist) {
    await query('DELETE FROM favorites WHERE user_id=? AND product_id=?', [req.user.id, id]);
    return res.json({ favored: false });
  }
  await query('INSERT INTO favorites (user_id,product_id) VALUES (?,?)', [req.user.id, id]);
  res.json({ favored: true });
});

router.post('/:id/buy', auth, blockSuspended, async (req, res) => {
  const p = await one('SELECT * FROM products WHERE id=?', [Number(req.params.id)]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.seller_id === req.user.id) return res.status(400).json({ message: '不能购买自己的商品' });
  if (p.status !== '在售') return res.status(400).json({ message: '该商品已不在售' });
  const r = await query(
    "INSERT INTO orders (product_id,buyer_id,seller_id,price,pickup,status) VALUES (?,?,?,?,?,'待自提')",
    [p.id, req.user.id, p.seller_id, p.price, p.pickup]
  );
  await query("UPDATE products SET status='已售出' WHERE id=?", [p.id]);
  await notify(p.seller_id, '交易', `你的商品「${p.title}」已售出`,
    `买家已付款，请在 3 日内到 ${p.pickup} 配合线下交接。`, '#/my/trade');
  await notify(req.user.id, '交易', `你已下单「${p.title}」`,
    `付款成功，请在 3 日内到 ${p.pickup} 与卖家完成线下交接。`, '#/my/trade');
  res.json({ orderId: r.insertId });
});

router.get('/:id/questions', auth, async (req, res) => {
  const id = Number(req.params.id);
  const p = await one('SELECT * FROM products WHERE id=?', [id]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  const rows = await query(
    `SELECT q.*, u.name, u.account FROM product_questions q JOIN users u ON u.id=q.user_id
     WHERE q.product_id=? ORDER BY q.id ASC`, [id]
  );
  res.json({
    product: { id: p.id, title: p.title, status: p.status, isMine: p.seller_id === req.user.id },
    list: rows.map(q => ({
      id: q.id,
      userId: q.user_id,
      name: q.name,
      sid: q.account,
      content: q.content,
      reply: q.reply,
      createdAt: q.created_at,
      mine: q.user_id === req.user.id
    }))
  });
});

router.post('/:id/questions', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const p = await one('SELECT * FROM products WHERE id=?', [id]);
  if (!p) return res.status(404).json({ message: '商品不存在' });
  if (p.status !== '在售') return res.status(400).json({ message: '该商品已售出，暂无法咨询' });
  const content = String((req.body && req.body.content) || '').trim().slice(0, 300);
  if (!content) return res.status(400).json({ message: '请输入留言内容' });
  const hit = await findSensitive(content);
  if (hit) return res.status(400).json({ message: '留言包含敏感词「' + hit + '」' });
  await query('INSERT INTO product_questions (product_id,user_id,content) VALUES (?,?,?)', [id, req.user.id, content]);
  if (p.seller_id !== req.user.id) {
    await notify(p.seller_id, '二手', `「${p.title}」收到新留言`, content, `#/product/${id}/qa`);
  }
  res.json({ ok: true });
});

router.put('/questions/:id', auth, async (req, res) => {
  const q = await one('SELECT * FROM product_questions WHERE id=?', [Number(req.params.id)]);
  if (!q) return res.status(404).json({ message: '留言不存在' });
  if (q.user_id !== req.user.id) return res.status(403).json({ message: '只能修改自己的留言' });
  const content = String((req.body && req.body.content) || '').trim().slice(0, 300);
  if (!content) return res.status(400).json({ message: '留言不能为空' });
  await query('UPDATE product_questions SET content=? WHERE id=?', [content, q.id]);
  res.json({ ok: true });
});

router.delete('/questions/:id', auth, async (req, res) => {
  const q = await one('SELECT * FROM product_questions WHERE id=?', [Number(req.params.id)]);
  if (!q) return res.status(404).json({ message: '留言不存在' });
  if (q.user_id !== req.user.id) return res.status(403).json({ message: '只能删除自己的留言' });
  await query('DELETE FROM product_questions WHERE id=?', [q.id]);
  res.json({ ok: true });
});

router.post('/questions/:id/reply', auth, blockSuspended, async (req, res) => {
  const q = await one(
    `SELECT q.*, p.seller_id, p.title FROM product_questions q JOIN products p ON p.id=q.product_id WHERE q.id=?`,
    [Number(req.params.id)]
  );
  if (!q) return res.status(404).json({ message: '留言不存在' });
  if (q.seller_id !== req.user.id) return res.status(403).json({ message: '只有卖家可以回复' });
  const reply = String((req.body && req.body.reply) || '').trim().slice(0, 300);
  if (!reply) return res.status(400).json({ message: '请输入回复内容' });
  await query('UPDATE product_questions SET reply=?,replied_at=NOW() WHERE id=?', [reply, q.id]);
  await notify(q.user_id, '二手', `卖家回复了你的留言：${q.title}`, reply, `#/product/${q.product_id}/qa`);
  res.json({ ok: true });
});

export default router;
