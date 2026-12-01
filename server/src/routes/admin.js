import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, adminOnly } from '../auth.js';
import { broadcast, notify } from '../realtime.js';

const router = Router();
router.use(auth, adminOnly);

router.get('/stats', async (req, res) => {
  const users = await one('SELECT COUNT(*) n FROM users');
  const invites = await one("SELECT COUNT(*) n FROM invites WHERE status<>'已取消'");
  const products = await one("SELECT COUNT(*) n FROM products WHERE status='在售'");
  const groups = await one('SELECT COUNT(*) n FROM buddy_groups');
  const pendingReports = await one("SELECT COUNT(*) n FROM reports WHERE status='待处理'");
  const pendingAppeals = await one("SELECT COUNT(*) n FROM appeals WHERE status='待处理'");
  const todayUsers = await one('SELECT COUNT(*) n FROM users WHERE DATE(created_at)=CURDATE()');
  const pendingWords = await one("SELECT COUNT(*) n FROM sensitive_words WHERE status='启用'");
  res.json({
    users: users.n,
    invites: invites.n,
    products: products.n,
    groups: groups.n,
    pendingReports: pendingReports.n,
    pendingAppeals: pendingAppeals.n,
    todayUsers: todayUsers.n,
    words: pendingWords.n
  });
});

router.get('/users', async (req, res) => {
  const kw = String(req.query.kw || '').trim();
  const params = [];
  let where = '';
  if (kw) {
    where = 'WHERE account LIKE ? OR name LIKE ? OR college LIKE ?';
    params.push(`%${kw}%`, `%${kw}%`, `%${kw}%`);
  }
  const rows = await query(
    `SELECT id,account,name,college,role,status,ban_until,ban_reason,created_at FROM users ${where} ORDER BY id ASC`, params
  );
  res.json(rows);
});

router.put('/users/:id/status', async (req, res) => {
  const status = String((req.body || {}).status || '');
  if (!['正常', '临时禁用', '永久封号'].includes(status)) {
    return res.status(400).json({ message: '状态不合法' });
  }
  const id = Number(req.params.id);
  const u = await one('SELECT * FROM users WHERE id=?', [id]);
  if (!u) return res.status(404).json({ message: '用户不存在' });
  if (u.role === 'admin') return res.status(400).json({ message: '不能封禁管理员账号' });
  const reason = String((req.body || {}).reason || '').slice(0, 200);
  // 封禁必须给出理由，让用户明白自己为什么被处理
  if (status !== '正常' && !reason.trim()) {
    return res.status(400).json({ message: '请填写封禁理由，让用户了解违规原因' });
  }
  let evidenceJson = null;
  if (status !== '正常') {
    const ev = Array.isArray((req.body || {}).evidence) ? (req.body.evidence.filter(Boolean).slice(0, 5)) : [];
    evidenceJson = ev.length ? JSON.stringify(ev) : null;
  }
  if (status === '临时禁用') {
    const days = Number((req.body || {}).days);
    if (!days || days <= 0 || days > 365) {
      return res.status(400).json({ message: '请选择有效的封禁天数（1-365 天）' });
    }
    await query('UPDATE users SET status=?, ban_until=DATE_ADD(NOW(), INTERVAL ? DAY), ban_reason=?, ban_evidence=? WHERE id=?',
      [status, days, reason, evidenceJson, id]);
  } else if (status === '永久封号') {
    await query('UPDATE users SET status=?, ban_until=NULL, ban_reason=?, ban_evidence=? WHERE id=?', [status, reason, evidenceJson, id]);
  } else {
    await query("UPDATE users SET status='正常', ban_until=NULL, ban_reason='', ban_evidence=NULL WHERE id=?", [id]);
  }
  // 被限制的账号：正在发布/进行的邀约作废，在售商品下架
  if (status === '临时禁用' || status === '永久封号') {
    await query(
      "UPDATE invites SET status='已取消' WHERE user_id=? AND status IN ('招募中','待确认','已匹配')", [id]
    );
    await query("UPDATE products SET status='已下架' WHERE seller_id=? AND status='在售'", [id]);
  }
  // 实时推送给在线用户：被封禁/解封立即感知，带上完整的 banReason / banEvidence
  const latest = await one('SELECT id,name,avatar,ban_until,ban_reason,ban_evidence FROM users WHERE id=?', [id]);
  let evArr = null;
  try { evArr = latest.ban_evidence ? JSON.parse(latest.ban_evidence) : null; } catch { evArr = null; }
  broadcast('user:update', {
    id: latest.id, name: latest.name, avatar: latest.avatar || null,
    status: latest.status, banUntil: latest.ban_until || null,
    banReason: latest.ban_reason || '', banEvidence: evArr
  });
  res.json({ ok: true });
});

router.get('/invites', async (req, res) => {
  const kw = String(req.query.kw || '').trim();
  const params = [];
  let where = '';
  if (kw) {
    where = 'WHERE i.title LIKE ? OR u.name LIKE ?';
    params.push(`%${kw}%`, `%${kw}%`);
  }
  const rows = await query(
    `SELECT i.*, u.name AS owner_name FROM invites i JOIN users u ON u.id=i.user_id
     ${where} ORDER BY i.id DESC`, params
  );
  res.json(rows);
});

router.put('/invites/:id/status', async (req, res) => {
  const status = String((req.body || {}).status || '');
  if (!['招募中', '已取消', '已匹配', '待确认'].includes(status)) {
    return res.status(400).json({ message: '状态不合法' });
  }
  await query('UPDATE invites SET status=? WHERE id=?', [status, Number(req.params.id)]);
  res.json({ ok: true });
});

router.get('/reports', async (req, res) => {
  const rows = await query(
    `SELECT r.*, u.name AS reporter_name FROM reports r JOIN users u ON u.id=r.reporter_id
     ORDER BY r.status='待处理' DESC, r.id DESC`
  );
  for (const r of rows) {
    r.images = (await query('SELECT path FROM report_images WHERE report_id=?', [r.id])).map(i => i.path);
  }
  res.json(rows);
});

router.put('/reports/:id', async (req, res) => {
  const status = String((req.body || {}).status || '');
  const opinion = String((req.body || {}).opinion || '').trim();
  if (!['已同意', '已驳回'].includes(status)) return res.status(400).json({ message: '处理结果不合法' });
  if (!opinion) return res.status(400).json({ message: '请填写处理意见' });
  const r = await one('SELECT * FROM reports WHERE id=?', [Number(req.params.id)]);
  if (!r) return res.status(404).json({ message: '举报不存在' });
  await query('UPDATE reports SET status=?,opinion=? WHERE id=?', [status, opinion, r.id]);
  res.json({ ok: true });
});

router.get('/appeals', async (req, res) => {
  const rows = await query(
    `SELECT a.*, u.name, u.account FROM appeals a JOIN users u ON u.id=a.user_id
     ORDER BY a.status='待处理' DESC, a.id DESC`
  );
  res.json(rows);
});

router.put('/appeals/:id', async (req, res) => {
  const status = String((req.body || {}).status || '');
  const opinion = String((req.body || {}).opinion || '').trim();
  if (!['已同意', '已驳回'].includes(status)) return res.status(400).json({ message: '处理结果不合法' });
  if (!opinion) return res.status(400).json({ message: '请填写处理意见' });
  const id = Number(req.params.id);
  const a = await one('SELECT * FROM appeals WHERE id=?', [id]);
  if (!a) return res.status(404).json({ message: '申诉不存在' });
  await query('UPDATE appeals SET status=?,opinion=? WHERE id=?', [status, opinion, id]);
  // 申诉通过：解除该账号的封禁状态，并实时同步给在线用户
  if (status === '已同意') {
    const u = await one('SELECT * FROM users WHERE id=?', [a.user_id]);
    if (u && u.status !== '正常') {
      await query("UPDATE users SET status='正常', ban_until=NULL, ban_reason='', ban_evidence=NULL WHERE id=?", [a.user_id]);
      const updated = await one('SELECT id,name,avatar FROM users WHERE id=?', [a.user_id]);
      broadcast('user:update', { id: updated.id, name: updated.name, avatar: updated.avatar || null, status: '正常', banUntil: null, banReason: '', banEvidence: null });
      await notify(a.user_id, '账号', '申诉已通过', '你的账号已恢复正常状态', '/appeals');
    }
  } else {
    await notify(a.user_id, '账号', '申诉已驳回', opinion || '管理员已驳回你的申诉', '/appeals');
  }
  res.json({ ok: true });
});

router.get('/sensitive-words', async (req, res) => {
  const kw = String(req.query.kw || '').trim();
  const params = [];
  let where = '';
  if (kw) {
    where = 'WHERE word LIKE ? OR type LIKE ?';
    params.push(`%${kw}%`, `%${kw}%`);
  }
  const rows = await query(`SELECT * FROM sensitive_words ${where} ORDER BY id ASC`, params);
  res.json(rows);
});

router.post('/sensitive-words', async (req, res) => {
  const text = String((req.body || {}).text || '');
  const type = (req.body || {}).type === '广告词' ? '广告词' : '违规词';
  const words = Array.from(new Set(
    text.split(/[\n,，、;；\s]+/).map(w => w.trim()).filter(w => w && w.length <= 32)
  ));
  if (!words.length) return res.status(400).json({ message: '请输入至少一个敏感词' });
  const exist = await query('SELECT word FROM sensitive_words');
  const existSet = new Set(exist.map(e => e.word));
  let added = 0, skipped = 0;
  for (const w of words) {
    if (existSet.has(w)) { skipped++; continue; }
    await query('INSERT INTO sensitive_words (word,type) VALUES (?,?)', [w, type]);
    existSet.add(w);
    added++;
  }
  res.json({ added, skipped, total: words.length });
});

router.put('/sensitive-words/:id', async (req, res) => {
  const id = Number(req.params.id);
  const w = await one('SELECT * FROM sensitive_words WHERE id=?', [id]);
  if (!w) return res.status(404).json({ message: '敏感词不存在' });
  const word = String((req.body || {}).word || w.word).trim();
  const type = (req.body || {}).type || w.type;
  const status = (req.body || {}).status || w.status;
  if (!word) return res.status(400).json({ message: '敏感词不能为空' });
  await query('UPDATE sensitive_words SET word=?,type=?,status=? WHERE id=?', [word, type, status, id]);
  res.json({ ok: true });
});

router.delete('/sensitive-words/:id', async (req, res) => {
  await query('DELETE FROM sensitive_words WHERE id=?', [Number(req.params.id)]);
  res.json({ ok: true });
});

router.post('/sensitive-words/bulk', async (req, res) => {
  const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.map(Number) : [];
  const action = (req.body || {}).action;
  if (!ids.length) return res.status(400).json({ message: '请选择敏感词' });
  const marks = ids.map(() => '?').join(',');
  if (action === 'delete') {
    await query(`DELETE FROM sensitive_words WHERE id IN (${marks})`, ids);
  } else if (action === 'enable' || action === 'disable') {
    await query(`UPDATE sensitive_words SET status=? WHERE id IN (${marks})`,
      [action === 'enable' ? '启用' : '禁用', ...ids]);
  } else {
    return res.status(400).json({ message: '操作不合法' });
  }
  res.json({ ok: true });
});

router.get('/categories', async (req, res) => {
  const rows = await query('SELECT * FROM categories ORDER BY sort,id');
  res.json(rows);
});

router.post('/categories', async (req, res) => {
  const name = String((req.body || {}).name || '').trim();
  if (!name) return res.status(400).json({ message: '请输入分类名称' });
  if (await one('SELECT id FROM categories WHERE name=?', [name])) {
    return res.status(409).json({ message: '分类已存在' });
  }
  const sort = Number((req.body || {}).sort) || 1;
  await query('INSERT INTO categories (name,sort,status) VALUES (?,?,?)', [name, sort, '启用']);
  res.json({ ok: true });
});

router.put('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const c = await one('SELECT * FROM categories WHERE id=?', [id]);
  if (!c) return res.status(404).json({ message: '分类不存在' });
  const name = String((req.body || {}).name || c.name).trim();
  const sort = Number((req.body || {}).sort) || c.sort;
  const status = (req.body || {}).status || c.status;
  await query('UPDATE categories SET name=?,sort=?,status=? WHERE id=?', [name, sort, status, id]);
  res.json({ ok: true });
});

router.delete('/categories/:id', async (req, res) => {
  await query('DELETE FROM categories WHERE id=?', [Number(req.params.id)]);
  res.json({ ok: true });
});

export default router;
