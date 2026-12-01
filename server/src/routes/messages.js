import { Router } from 'express';
import { query, one } from '../db.js';
import { auth } from '../auth.js';
import { notify } from '../realtime.js';

const router = Router();

router.get('/notifications', auth, async (req, res) => {
  const rows = await query(
    'SELECT * FROM notifications WHERE user_id=? ORDER BY is_read ASC, id DESC LIMIT 100', [req.user.id]
  );
  res.json(rows.map(n => ({ ...n, is_read: !!n.is_read })));
});

router.post('/notifications/read-all', auth, async (req, res) => {
  await query('UPDATE notifications SET is_read=1 WHERE user_id=?', [req.user.id]);
  res.json({ ok: true });
});

router.post('/notifications/:id/read', auth, async (req, res) => {
  await query('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
});

router.post('/reports', auth, async (req, res) => {
  const { targetType, targetId, targetTitle, reason, description, images } = req.body || {};
  const desc = String(description || '').trim();
  if (!desc) return res.status(400).json({ message: '请填写情况阐述' });
  if (!Array.isArray(images) || !images.length) return res.status(400).json({ message: '请至少上传 1 张证据图片' });
  const r = await query(
    `INSERT INTO reports (reporter_id,target_type,target_id,target_title,reason,description)
     VALUES (?,?,?,?,?,?)`,
    [req.user.id, String(targetType || 'other'), Number(targetId) || 0,
      String(targetTitle || '').slice(0, 120), String(reason || '其他'), desc.slice(0, 500)]
  );
  for (const img of images.slice(0, 6)) {
    await query('INSERT INTO report_images (report_id,path) VALUES (?,?)', [r.insertId, img]);
  }
  res.json({ ok: true });
});

router.get('/reports/mine', auth, async (req, res) => {
  const rows = await query(
    'SELECT * FROM reports WHERE reporter_id=? ORDER BY id DESC', [req.user.id]
  );
  res.json(rows);
});

router.post('/appeals', auth, async (req, res) => {
  const { type, reason } = req.body || {};
  const rs = String(reason || '').trim();
  if (!rs) return res.status(400).json({ message: '请填写申诉原因' });
  // 申诉类型固定为账号申诉（不再让用户选择，避免选错）
  const r = await query('INSERT INTO appeals (user_id,type,reason) VALUES (?,?,?)',
    [req.user.id, '账号申诉', rs.slice(0, 300)]);
  res.json({ id: r.insertId });
});

router.get('/appeals/mine', auth, async (req, res) => {
  const rows = await query('SELECT * FROM appeals WHERE user_id=? ORDER BY id DESC', [req.user.id]);
  res.json(rows);
});

export default router;
