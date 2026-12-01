import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, blockSuspended } from '../auth.js';
import { notify, emitGroup, findSensitive } from '../realtime.js';

const router = Router();

async function isMember(groupId, userId) {
  return !!(await one('SELECT id FROM group_members WHERE group_id=? AND user_id=?', [groupId, userId]));
}

async function memberCount(groupId) {
  const r = await one('SELECT COUNT(*) n FROM group_members WHERE group_id=?', [groupId]);
  return r.n;
}

router.get('/mine/list', auth, async (req, res) => {
  const groups = await query(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) AS member_count,
      (SELECT COUNT(*) FROM group_join_requests r WHERE r.group_id=g.id AND r.status='待审批') AS pending_count
     FROM buddy_groups g JOIN group_members me ON me.group_id=g.id AND me.user_id=?
     ORDER BY g.id DESC`, [req.user.id]
  );
  if (!groups.length) return res.json([]);
  const ids = groups.map(g => g.id);
  const lasts = await query(
    `SELECT gm.*, u.name AS user_name FROM group_messages gm JOIN users u ON u.id=gm.user_id
     WHERE gm.group_id IN (${ids.map(() => '?').join(',')}) ORDER BY gm.id DESC`, ids
  );
  const lastMap = {};
  lasts.forEach(m => { if (!lastMap[m.group_id]) lastMap[m.group_id] = m; });
  const members = await query(
    `SELECT gm.group_id, u.name FROM group_members gm JOIN users u ON u.id=gm.user_id
     WHERE gm.group_id IN (${ids.map(() => '?').join(',')}) ORDER BY gm.id`, ids
  );
  const memberMap = {};
  members.forEach(m => {
    (memberMap[m.group_id] = memberMap[m.group_id] || []).push(m.name);
  });
  res.json(groups.map(g => ({
    id: g.id,
    name: g.name,
    type: g.type,
    announcement: g.announcement,
    activity: g.activity,
    capacity: g.capacity,
    ownerId: g.owner_id,
    inviteId: g.invite_id,
    isOpen: !!g.is_open,
    memberCount: g.member_count,
    pendingCount: g.pending_count,
    members: memberMap[g.id] || [],
    lastMessage: lastMap[g.id]
      ? { content: lastMap[g.id].recalled ? '消息已撤回' : lastMap[g.id].content, time: lastMap[g.id].created_at, user: lastMap[g.id].user_name }
      : null
  })));
});

router.get('/recs/list', auth, async (req, res) => {
  const groups = await query(
    `SELECT g.*, u.name AS owner_name,
      (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) AS member_count
     FROM buddy_groups g JOIN users u ON u.id=g.owner_id
     WHERE g.is_open=1 ORDER BY g.id ASC`
  );
  const mine = await query('SELECT group_id FROM group_members WHERE user_id=?', [req.user.id]);
  const mineSet = new Set(mine.map(m => m.group_id));
  const reqs = await query('SELECT group_id,status FROM group_join_requests WHERE user_id=?', [req.user.id]);
  const reqMap = {};
  reqs.forEach(r => (reqMap[r.group_id] = r.status));
  const list = groups
    .filter(g => !mineSet.has(g.id))
    .map(g => ({
      id: g.id,
      name: g.name,
      type: g.type,
      desc: g.announcement,
      activity: g.activity,
      ownerName: g.owner_name,
      capacity: g.capacity,
      memberCount: g.member_count,
      tags: [],
      full: g.member_count >= g.capacity,
      requestStatus: reqMap[g.id] || null
    }));
  res.json(list);
});

router.get('/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const g = await one(
    `SELECT g.*, u.name AS owner_name, i.status AS invite_status,
      (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) AS member_count
     FROM buddy_groups g JOIN users u ON u.id=g.owner_id
     LEFT JOIN invites i ON i.id=g.invite_id WHERE g.id=?`, [id]
  );
  if (!g) return res.status(404).json({ message: '群聊不存在' });
  const members = await query(
    `SELECT u.id,u.name,u.college,m.role,m.joined_at FROM group_members m JOIN users u ON u.id=m.user_id
     WHERE m.group_id=? ORDER BY m.id`, [id]
  );
  const mine = members.some(m => m.id === req.user.id);
  const joinReq = await one('SELECT status FROM group_join_requests WHERE group_id=? AND user_id=?', [id, req.user.id]);
  let pending = [];
  if (mine) {
    pending = await query(
      `SELECT r.id,r.created_at,u.id AS user_id,u.name,u.college FROM group_join_requests r
       JOIN users u ON u.id=r.user_id WHERE r.group_id=? AND r.status='待审批' ORDER BY r.id`, [id]
    );
  }
  res.json({
    id: g.id,
    name: g.name,
    type: g.type,
    announcement: g.announcement,
    activity: g.activity,
    capacity: g.capacity,
    ownerId: g.owner_id,
    ownerName: g.owner_name,
    isOpen: !!g.is_open,
    inviteId: g.invite_id,
    inviteStatus: g.invite_status,
    archived: ['已完成', '已取消'].includes(g.invite_status),
    memberCount: g.member_count,
    members,
    isMember: mine,
    myRole: members.find(m => m.id === req.user.id)?.role || null,
    joinRequestStatus: joinReq ? joinReq.status : null,
    pendingRequests: pending
  });
});

router.get('/:id/messages', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!(await isMember(id, req.user.id))) return res.status(403).json({ message: '仅群成员可查看聊天' });
  const rows = await query(
    `SELECT gm.id,gm.group_id,gm.user_id,gm.content,gm.recalled,gm.created_at,u.name AS user_name
     FROM group_messages gm JOIN users u ON u.id=gm.user_id
     WHERE gm.group_id=? ORDER BY gm.id ASC LIMIT 300`, [id]
  );
  res.json(rows.map(m => ({
    id: m.id, group_id: m.group_id, user_id: m.user_id, user_name: m.user_name,
    content: m.recalled ? '消息已撤回' : m.content, recalled: !!m.recalled, created_at: m.created_at
  })));
});

router.put('/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const g = await one('SELECT * FROM buddy_groups WHERE id=?', [id]);
  if (!g) return res.status(404).json({ message: '群聊不存在' });
  if (g.owner_id !== req.user.id) return res.status(403).json({ message: '只有群主可以修改群资料' });
  const name = String((req.body && req.body.name) || '').trim() || g.name;
  const announcement = String((req.body && req.body.announcement) || '').slice(0, 255);
  await query('UPDATE buddy_groups SET name=?,announcement=? WHERE id=?', [name, announcement, id]);
  res.json({ ok: true });
});

router.post('/:id/open', auth, async (req, res) => {
  const id = Number(req.params.id);
  const g = await one('SELECT * FROM buddy_groups WHERE id=?', [id]);
  if (!g) return res.status(404).json({ message: '群聊不存在' });
  if (g.owner_id !== req.user.id) return res.status(403).json({ message: '只有群主可以设置对外开放' });
  const open = !!(req.body && req.body.open);
  await query('UPDATE buddy_groups SET is_open=? WHERE id=?', [open ? 1 : 0, id]);
  const msg = await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
    [id, req.user.id, open ? '群主已将本群重新对外开放。' : '群主已关闭本群对外入口，仅成员可见。']);
  emitGroup(id, 'group:new', {
    id: msg.insertId, group_id: id, user_id: req.user.id, user_name: req.user.name,
    content: open ? '群主已将本群重新对外开放。' : '群主已关闭本群对外入口，仅成员可见。',
    created_at: new Date().toISOString(), system: true
  });
  res.json({ ok: true, isOpen: open });
});

router.post('/:id/join-request', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const g = await one(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) AS member_count
     FROM buddy_groups g WHERE g.id=?`, [id]
  );
  if (!g) return res.status(404).json({ message: '群聊不存在' });
  if (await isMember(id, req.user.id)) return res.status(400).json({ message: '你已在该群聊中' });
  if (!g.is_open) return res.status(400).json({ message: '该群已关闭对外，无法申请加入' });
  if (g.member_count >= g.capacity) return res.status(400).json({ message: '该群已满员' });
  const exist = await one('SELECT * FROM group_join_requests WHERE group_id=? AND user_id=?', [id, req.user.id]);
  if (exist && exist.status === '待审批') return res.status(400).json({ message: '申请已提交，等待成员审批' });
  if (exist) {
    await query("UPDATE group_join_requests SET status='待审批',created_at=NOW(),reviewed_by=NULL,reviewed_at=NULL WHERE id=?", [exist.id]);
  } else {
    await query('INSERT INTO group_join_requests (group_id,user_id) VALUES (?,?)', [id, req.user.id]);
  }
  const members = await query('SELECT user_id FROM group_members WHERE group_id=?', [id]);
  for (const m of members) {
    await notify(m.user_id, '群聊', `${req.user.name} 申请加入「${g.name}」`,
      '请进入群资料审批该加入申请。', `#/group/${id}`);
  }
  emitGroup(id, 'group:join-request', { groupId: id, userName: req.user.name });
  res.json({ ok: true });
});

router.post('/join-requests/:id/decision', auth, async (req, res) => {
  const rid = Number(req.params.id);
  const action = req.body && req.body.action === 'reject' ? 'reject' : 'approve';
  const r = await one(
    `SELECT r.*, g.name AS group_name, g.capacity FROM group_join_requests r
     JOIN buddy_groups g ON g.id=r.group_id WHERE r.id=?`, [rid]
  );
  if (!r) return res.status(404).json({ message: '申请不存在' });
  if (!(await isMember(r.group_id, req.user.id))) return res.status(403).json({ message: '仅群成员可以审批' });
  if (r.status !== '待审批') return res.status(400).json({ message: '该申请已处理' });

  if (action === 'reject') {
    await query("UPDATE group_join_requests SET status='已拒绝',reviewed_by=?,reviewed_at=NOW() WHERE id=?",
      [req.user.id, rid]);
    await notify(r.user_id, '群聊', `加入申请未通过：${r.group_name}`, '群成员暂未同意你的加入申请。', '#/plaza');
    return res.json({ ok: true });
  }
  const cnt = await memberCount(r.group_id);
  if (cnt >= r.capacity) return res.status(400).json({ message: '群聊已满员' });
  await query("UPDATE group_join_requests SET status='已通过',reviewed_by=?,reviewed_at=NOW() WHERE id=?",
    [req.user.id, rid]);
  await query("INSERT IGNORE INTO group_members (group_id,user_id,role) VALUES (?,?,'member')", [r.group_id, r.user_id]);
  const applicant = await one('SELECT name FROM users WHERE id=?', [r.user_id]);
  const msg = await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
    [r.group_id, req.user.id, `${applicant.name} 已加入群聊`]);
  emitGroup(r.group_id, 'group:new', {
    id: msg.insertId, group_id: r.group_id, user_id: req.user.id, user_name: req.user.name,
    content: `${applicant.name} 已加入群聊`, created_at: new Date().toISOString(), system: true
  });
  await notify(r.user_id, '群聊', `已加入群聊：${r.group_name}`, '成员已同意你的申请，现在可以进群聊天了。', `#/chat/${r.group_id}`);
  res.json({ ok: true, groupId: r.group_id });
});

router.post('/:id/leave', auth, async (req, res) => {
  const id = Number(req.params.id);
  const g = await one('SELECT * FROM buddy_groups WHERE id=?', [id]);
  if (!g) return res.status(404).json({ message: '群聊不存在' });
  if (!(await isMember(id, req.user.id))) return res.status(400).json({ message: '你不在该群聊中' });
  await query('DELETE FROM group_members WHERE group_id=? AND user_id=?', [id, req.user.id]);
  const rest = await query('SELECT * FROM group_members WHERE group_id=? ORDER BY id LIMIT 1', [id]);
  if (!rest.length) {
    await query('DELETE FROM group_messages WHERE group_id=?', [id]);
    await query('DELETE FROM group_join_requests WHERE group_id=?', [id]);
    await query('DELETE FROM buddy_groups WHERE id=?', [id]);
    if (g.invite_id) await query("UPDATE invites SET status='已取消' WHERE id=?", [g.invite_id]);
  } else if (g.owner_id === req.user.id) {
    await query("UPDATE group_members SET role='owner' WHERE id=?", [rest[0].id]);
    await query('UPDATE buddy_groups SET owner_id=? WHERE id=?', [rest[0].user_id, id]);
    await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
      [id, req.user.id, '群主已退出，群主身份已转交给最早的成员。']);
  }
  res.json({ ok: true });
});

export default router;
