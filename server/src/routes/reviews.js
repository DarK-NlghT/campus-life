import { Router } from 'express';
import { query, one } from '../db.js';
import { auth } from '../auth.js';

const router = Router();

router.get('/received', auth, async (req, res) => {
  const rows = await query('SELECT * FROM reviews WHERE reviewee_id=? ORDER BY id DESC', [req.user.id]);
  if (!rows.length) {
    return res.json({ count: 0, score: null, punctual: null, feeling: null, promise: null, tags: [] });
  }
  const avg = k => Number((rows.reduce((s, r) => s + r[k], 0) / rows.length).toFixed(1));
  const score = Number((rows.reduce((s, r) => s + (r.punctual + r.feeling + r.promise) / 3, 0) / rows.length).toFixed(1));
  const tags = [];
  const punctualOk = rows.filter(r => r.punctual >= 4).length;
  const warmOk = rows.filter(r => r.feeling >= 4).length;
  const promiseOk = rows.filter(r => r.promise >= 4).length;
  const lateNo = rows.filter(r => r.punctual <= 2).length;
  const quitNo = rows.filter(r => r.promise <= 2).length;
  if (punctualOk) tags.push(`准时到达 ${punctualOk}`);
  if (warmOk) tags.push(`相处舒服 ${warmOk}`);
  if (promiseOk) tags.push(`履约到位 ${promiseOk}`);
  if (lateNo) tags.push(`略有迟到 ${lateNo}`);
  if (quitNo) tags.push(`中途离场 ${quitNo}`);
  res.json({
    count: rows.length,
    score,
    punctual: avg('punctual'),
    feeling: avg('feeling'),
    promise: avg('promise'),
    tags
  });
});

router.get('/sent', auth, async (req, res) => {
  const rows = await query(
    `SELECT r.*, COALESCE(i.title,'历史搭子评价') AS invite_title, u.name AS reviewee_name
     FROM reviews r LEFT JOIN invites i ON i.id=r.invite_id JOIN users u ON u.id=r.reviewee_id
     WHERE r.reviewer_id=? ORDER BY r.id DESC`, [req.user.id]
  );
  res.json(rows);
});

// 查询我对某位搭子的匿名评价（用于按钮显示「保存并修改」）
router.get('/buddy/:userId', auth, async (req, res) => {
  const rid = Number(req.params.userId);
  const row = await one(
    `SELECT id,punctual,feeling,promise,note,status FROM reviews
     WHERE reviewer_id=? AND reviewee_id=? ORDER BY id DESC LIMIT 1`,
    [req.user.id, rid]
  );
  res.json({ reviewed: !!row, review: row || null });
});

// 匿名评价某位搭子（我的历史搭子页直接评价，不通知被评价人）
router.post('/buddy', auth, async (req, res) => {
  const rid = Number((req.body || {}).revieweeId);
  const target = await one('SELECT id,name FROM users WHERE id=?', [rid]);
  if (!target) return res.status(404).json({ message: '被评价的用户不存在' });
  if (rid === req.user.id) return res.status(400).json({ message: '不能评价自己' });
  const p = Number((req.body || {}).punctual);
  const f = Number((req.body || {}).feeling);
  const c = Number((req.body || {}).promise);
  if (![p, f, c].every(v => v >= 0 && v <= 5)) return res.status(400).json({ message: '三项评分均为 0-5 星' });
  if (p === 0 && f === 0 && c === 0) return res.status(400).json({ message: '至少一项评分大于 0' });
  const note = String((req.body || {}).note || '').slice(0, 300);
  const exist = await one(
    'SELECT id FROM reviews WHERE reviewer_id=? AND reviewee_id=? ORDER BY id DESC LIMIT 1',
    [req.user.id, rid]
  );
  if (exist) {
    await query("UPDATE reviews SET punctual=?,feeling=?,promise=?,note=?,status='已生效' WHERE id=?",
      [p, f, c, note, exist.id]);
  } else {
    await query(
      `INSERT INTO reviews (invite_id,reviewer_id,reviewee_id,punctual,feeling,promise,note,status)
       VALUES (NULL,?,?,?,?,?,?,'已生效')`,
      [req.user.id, rid, p, f, c, note]
    );
  }
  // 匿名：不发送任何通知给被评价人
  res.json({ ok: true });
});

router.get('/targets/:inviteId', auth, async (req, res) => {
  const inviteId = Number(req.params.inviteId);
  const inv = await one('SELECT * FROM invites WHERE id=?', [inviteId]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  const group = await one('SELECT * FROM buddy_groups WHERE invite_id=?', [inviteId]);
  if (!group) return res.json([]);
  const member = await one('SELECT id FROM group_members WHERE group_id=? AND user_id=?', [group.id, req.user.id]);
  if (!member) return res.json([]);
  const rows = await query(
    `SELECT u.id,u.name FROM group_members m JOIN users u ON u.id=m.user_id
     WHERE m.group_id=? AND m.user_id<>?`, [group.id, req.user.id]
  );
  const reviewed = await query('SELECT reviewee_id FROM reviews WHERE invite_id=? AND reviewer_id=?',
    [inviteId, req.user.id]);
  const done = new Set(reviewed.map(r => r.reviewee_id));
  res.json(rows.map(r => ({ id: r.id, name: r.name, reviewed: done.has(r.id) })));
});

router.post('/', auth, async (req, res) => {
  const { inviteId, revieweeId, punctual, feeling, promise, note } = req.body || {};
  const ii = Number(inviteId);
  const inv = await one('SELECT * FROM invites WHERE id=?', [ii]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  const group = await one('SELECT * FROM buddy_groups WHERE invite_id=?', [ii]);
  if (!group) return res.status(400).json({ message: '该邀约尚未建群，无法评价' });
  const members = await query('SELECT user_id FROM group_members WHERE group_id=?', [group.id]);
  const ids = members.map(m => m.user_id);
  if (!ids.includes(req.user.id)) return res.status(403).json({ message: '仅参与者可以评价' });
  if (!ids.includes(Number(revieweeId))) return res.status(400).json({ message: '被评价人不在本次活动中' });
  if (Number(revieweeId) === req.user.id) return res.status(400).json({ message: '不能评价自己' });
  const p = Number(punctual), f = Number(feeling), c = Number(promise);
  if (![p, f, c].every(v => v >= 0 && v <= 5)) return res.status(400).json({ message: '三项评分均为 0-5 星' });
  if (p === 0 && f === 0 && c === 0) return res.status(400).json({ message: '至少一项评分大于 0' });
  const exist = await one('SELECT id FROM reviews WHERE invite_id=? AND reviewer_id=? AND reviewee_id=?',
    [ii, req.user.id, Number(revieweeId)]);
  if (exist) return res.status(400).json({ message: '你已经评价过这位同学' });
  await query(
    `INSERT INTO reviews (invite_id,reviewer_id,reviewee_id,punctual,feeling,promise,note,status)
     VALUES (?,?,?,?,?,?,?,'已生效')`,
    [ii, req.user.id, Number(revieweeId), p, f, c, String(note || '').slice(0, 300)]
  );
  // 匿名：不通知被评价人，直接生效计入平均分
  res.json({ ok: true });
});

router.put('/:id', auth, async (req, res) => {
  const r = await one('SELECT * FROM reviews WHERE id=?', [Number(req.params.id)]);
  if (!r) return res.status(404).json({ message: '评价不存在' });
  if (r.reviewer_id !== req.user.id) return res.status(403).json({ message: '只能修改自己发出的评价' });
  if (r.status === '已生效') return res.status(400).json({ message: '已生效的评价不可修改' });
  const { punctual, feeling, promise, note } = req.body || {};
  const p = Number(punctual), f = Number(feeling), c = Number(promise);
  if (![p, f, c].every(v => v >= 1 && v <= 5)) return res.status(400).json({ message: '三项评分均为必填' });
  await query(
    "UPDATE reviews SET punctual=?,feeling=?,promise=?,note=?,status='已生效' WHERE id=?",
    [p, f, c, String(note || '').slice(0, 300), r.id]
  );
  res.json({ ok: true });
});

export default router;
