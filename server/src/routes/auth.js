import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, one } from '../db.js';
import { auth, sign, publicUser } from '../auth.js';
import { broadcast } from '../realtime.js';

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

// 忘记密码：通过学号 + 姓名验证身份后重置密码
router.post('/reset-password', async (req, res) => {
  const { account, name, newPassword } = req.body || {};
  const acc = String(account || '').trim();
  const nm = String(name || '').trim();
  const pwd = String(newPassword || '').trim();
  if (!acc || !nm) return res.status(400).json({ message: '请填写学号和姓名' });
  if (pwd.length < 6) return res.status(400).json({ message: '新密码至少 6 位' });
  const user = await one('SELECT * FROM users WHERE account=?', [acc]);
  if (!user) return res.status(400).json({ message: '该学号不存在' });
  if (user.name !== nm) return res.status(400).json({ message: '姓名与注册信息不符' });
  if (user.status === '永久封号') return res.status(403).json({ message: '该账号已被永久封禁，无法重置密码' });
  const hash = bcrypt.hashSync(pwd, 10);
  await query('UPDATE users SET password=? WHERE id=?', [hash, user.id]);
  res.json({ ok: true });
});

router.get('/me', auth, async (req, res) => {
  const u = req.user;
  const tags = (await query('SELECT tag FROM user_tags WHERE user_id=?', [u.id])).map(r => r.tag);
  const mineInv = await one("SELECT COUNT(*) n FROM invites WHERE user_id=? AND status<>'已取消'", [u.id]);
  // 我参与的邀约：申请通过/待确认 + 一对一私聊 + 已加入群聊（排除自己发起的）
  const joinedInv = await one(
    `SELECT COUNT(*) n FROM invites i
     WHERE i.user_id<>? AND i.status<>'已取消' AND (
       EXISTS (SELECT 1 FROM invite_applications a
               WHERE a.invite_id=i.id AND a.user_id=? AND a.status IN ('待确认','已通过'))
       OR EXISTS (SELECT 1 FROM private_chats c
                  WHERE c.invite_id=i.id AND c.partner_id=?)
       OR EXISTS (SELECT 1 FROM group_members m JOIN buddy_groups g ON g.id=m.group_id
                  WHERE g.invite_id=i.id AND m.user_id=? AND m.role<>'owner')
     )`,
    [u.id, u.id, u.id, u.id]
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
  const { name, college, bio, tags, avatar } = req.body || {};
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
  // 修改头像
  if (typeof avatar === 'string') {
    await query('UPDATE users SET avatar=? WHERE id=?', [avatar.slice(0, 5000000), req.user.id]);
  } else if (avatar === null) {
    await query('UPDATE users SET avatar=NULL WHERE id=?', [req.user.id]);
  }
  const user = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  // 头像 / 昵称变更后广播给所有在线用户，使对方页面实时刷新
  broadcast('user:update', { id: user.id, name: user.name, avatar: user.avatar || null });
  res.json({ user: publicUser(user) });
});

// 获取历史搭子（我在已完成/已匹配邀约中匹配到的搭子）
router.get('/buddies/history', auth, async (req, res) => {
  // 一对一邀约的搭子
  const privates = await query(
    `SELECT c.*, i.title, i.start_time FROM private_chats c
     JOIN invites i ON i.id=c.invite_id
     WHERE c.owner_id=? OR c.partner_id=? ORDER BY c.id DESC`,
    [req.user.id, req.user.id]
  );
  const privateBuddies = [];
  for (const c of privates) {
    const peerId = c.owner_id === req.user.id ? c.partner_id : c.owner_id;
    const peer = await one('SELECT * FROM users WHERE id=?', [peerId]);
    if (peer) {
      privateBuddies.push({
        id: peer.id,
        name: peer.name,
        avatar: peer.avatar || null,
        account: peer.account,
        college: peer.college,
        inviteTitle: c.title,
        startTime: c.start_time,
        type: '一对一搭子'
      });
    }
  }

  // 群聊中的搭子（在已匹配/已完成邀约关联的群里和我同群的人）
  const groupBuddies = await query(
    `SELECT u.id,u.name,u.avatar,u.account,u.college,
      g.name AS group_name,g.activity,i.title AS invite_title,i.start_time AS invite_time
     FROM group_members m1
     JOIN group_members m2 ON m1.group_id=m2.group_id AND m2.user_id<>m1.user_id
     JOIN users u ON u.id=m2.user_id
     JOIN buddy_groups g ON g.id=m1.group_id
     LEFT JOIN invites i ON i.id=g.invite_id
     WHERE m1.user_id=? AND (i.status='已匹配' OR i.status='已完成' OR i.status IS NULL)`,
    [req.user.id]
  );
  const seen = new Set();
  const list = [];
  for (const b of [...groupBuddies, ...privateBuddies]) {
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    list.push(b);
  }
  res.json(list);
});

router.get('/tags', auth, async (req, res) => {
  const rows = await query('SELECT DISTINCT tag FROM user_tags ORDER BY tag');
  res.json(rows.map(r => r.tag));
});

export default router;
