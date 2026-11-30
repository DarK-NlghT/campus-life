import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, one } from '../db.js';
import { auth, sign, publicUser } from '../auth.js';

const router = Router();

router.post('/register', async (req, res) => {
  const { account, password, name, college } = req.body || {};
  const acc = String(account || '').trim();
  const pwd = String(password || '').trim();
  const nm = String(name || '').trim();
  if (acc.length < 4 || acc.length > 20) return res.status(400).json({ message: '学号长度需为 4-20 位' });
  if (pwd.length < 6) return res.status(400).json({ message: '密码至少 6 位' });
  if (!nm) return res.status(400).json({ message: '请填写姓名' });
  if (await one('SELECT id FROM users WHERE account=?', [acc])) {
    return res.status(409).json({ message: '该学号已注册，请直接登录' });
  }
  const hash = bcrypt.hashSync(pwd, 10);
  const r = await query(
    "INSERT INTO users (account,password,name,college) VALUES (?,?,?,?)",
    [acc, hash, nm, String(college || '信息工程学院').trim()]
  );
  const user = await one('SELECT * FROM users WHERE id=?', [r.insertId]);
  res.json({ token: sign(user), user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const { account, password } = req.body || {};
  const acc = String(account || '').trim();
  const pwd = String(password || '').trim();
  if (!acc || !pwd) return res.status(400).json({ message: '请输入账号和密码' });
  const user = await one('SELECT * FROM users WHERE account=?', [acc]);
  if (!user || !bcrypt.compareSync(pwd, user.password)) {
    return res.status(401).json({ message: '账号或密码错误' });
  }
  if (user.status === '永久封号') return res.status(403).json({ message: '该账号已被永久封禁' });
  res.json({ token: sign(user), user: publicUser(user) });
});

router.get('/me', auth, async (req, res) => {
  const u = req.user;
  const tags = (await query('SELECT tag FROM user_tags WHERE user_id=?', [u.id])).map(r => r.tag);
  const mineInv = await one("SELECT COUNT(*) n FROM invites WHERE user_id=? AND status<>'已取消'", [u.id]);
  const joinedInv = await one(
    "SELECT COUNT(*) n FROM invite_applications WHERE user_id=? AND status<>'已拒绝'", [u.id]
  );
  const buddy = await one(
    `SELECT COUNT(DISTINCT m2.user_id) n FROM group_members m1
     JOIN group_members m2 ON m1.group_id=m2.group_id
     WHERE m1.user_id=? AND m2.user_id<>?`, [u.id, u.id]
  );
  const score = await one(
    'SELECT AVG((punctual+feeling+promise)/3) s FROM reviews WHERE reviewee_id=?', [u.id]
  );
  const onSale = await one("SELECT COUNT(*) n FROM products WHERE seller_id=? AND status='在售'", [u.id]);
  const unread = await one('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND is_read=0', [u.id]);

  res.json({
    user: publicUser(u),
    tags,
    stats: {
      myInvites: mineInv.n,
      joinedInvites: joinedInv.n,
      buddies: buddy.n,
      score: score.s ? Number(Number(score.s).toFixed(1)) : null,
      onSale: onSale.n,
      unread: unread.n
    }
  });
});

router.put('/me', auth, async (req, res) => {
  const { name, college, bio, tags } = req.body || {};
  const nm = String(name || '').trim() || req.user.name;
  const cl = String(college || '').trim() || req.user.college;
  const b = String(bio || '').slice(0, 255);
  await query('UPDATE users SET name=?, college=?, bio=? WHERE id=?', [nm, cl, b, req.user.id]);
  if (Array.isArray(tags)) {
    await query('DELETE FROM user_tags WHERE user_id=?', [req.user.id]);
    for (const t of tags.slice(0, 8)) {
      await query('INSERT IGNORE INTO user_tags (user_id,tag) VALUES (?,?)', [req.user.id, String(t).slice(0, 16)]);
    }
  }
  const user = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ user: publicUser(user) });
});

router.get('/tags', auth, async (req, res) => {
  const rows = await query('SELECT DISTINCT tag FROM user_tags ORDER BY tag');
  res.json(rows.map(r => r.tag));
});

export default router;
