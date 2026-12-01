import { Router } from 'express';
import { query, one } from '../db.js';
import { auth, blockSuspended } from '../auth.js';
import { notify, emitGroup, findSensitive } from '../realtime.js';

const router = Router();

function splitTime(t) {
  return String(t || '').slice(0, 16);
}

async function inviteRows(where = '', params = []) {
  const rows = await query(
    `SELECT i.*, u.name AS owner_name, u.college AS owner_college,
      (SELECT GROUP_CONCAT(t.tag ORDER BY t.tag) FROM invite_tags t WHERE t.invite_id=i.id) AS tag_str,
      (SELECT COUNT(*) FROM invite_applications a WHERE a.invite_id=i.id AND a.status='已通过') AS approved_count,
      (SELECT g.id FROM buddy_groups g WHERE g.invite_id=i.id LIMIT 1) AS group_id
     FROM invites i JOIN users u ON u.id=i.user_id
     ${where} ORDER BY i.start_time ASC`, params
  );
  return rows;
}

function scoreOf(tags, myTags, id) {
  const shared = tags.filter(t => myTags.includes(t)).length;
  return Math.min(99, 70 + shared * 8 + (id * 7) % 13);
}

function mapInvite(r, myTags, relation, appliedStatus) {
  const tags = r.tag_str ? r.tag_str.split(',') : [];
  let rel = relation;
  if (Number(r.user_id) === Number(myTags.userId)) rel = 'mine';
  return {
    id: r.id,
    ownerId: Number(r.user_id),
    title: r.title,
    type: r.type,
    time: splitTime(r.start_time),
    place: r.place,
    count: r.need_count,
    note: r.note,
    status: r.status,
    groupType: r.group_type,
    tags,
    match: scoreOf(tags, myTags.tags, r.id),
    ownerName: r.owner_name,
    ownerCollege: r.owner_college,
    approvedCount: r.approved_count,
    groupId: r.group_id,
    oneToOne: !r.group_id && Number(r.need_count) <= 2,
    relation: rel,
    appliedStatus: appliedStatus || null,
    completedAt: r.completed_at || null,
    createdAt: r.created_at
  };
}

async function context(req) {
  const tags = (await query('SELECT tag FROM user_tags WHERE user_id=?', [req.user.id])).map(r => r.tag);
  const apps = await query('SELECT invite_id,status FROM invite_applications WHERE user_id=?', [req.user.id]);
  const appMap = {};
  apps.forEach(a => (appMap[a.invite_id] = a.status));
  return { userId: req.user.id, tags: tags, appMap };
}

// 广场：只展示招募中的邀约，已匹配/已完成/已取消的不出现
router.get('/', auth, async (req, res) => {
  const ctx = await context(req);
  const filterTags = String(req.query.tags || '').split(',').filter(Boolean);
  const sort = req.query.sort === 'time' ? 'time' : 'match';
  const rows = await inviteRows("WHERE i.status='招募中' AND i.user_id<>?", [req.user.id]);
  let list = rows.map(r => {
    const applied = ctx.appMap[r.id];
    const rel = applied === '已通过' || applied === '待确认' ? 'joined' : 'other';
    return mapInvite(r, ctx, rel, applied || null);
  });
  if (filterTags.length) {
    list = list.filter(i => filterTags.every(t => i.tags.includes(t)));
  }
  const pcs = await query('SELECT invite_id FROM private_chats WHERE partner_id=?', [req.user.id]);
  const pcSet = new Set(pcs.map(p => p.invite_id));
  if (pcSet.size) {
    list = list.map(i => (pcSet.has(i.id) ? { ...i, relation: 'joined', appliedStatus: '已接受' } : i));
  }
  list.sort((a, b) => (sort === 'time' ? a.time.localeCompare(b.time) : b.match - a.match));
  res.json(list);
});

router.get('/mine', auth, async (req, res) => {
  const ctx = await context(req);
  const type = req.query.type === 'joined' ? 'joined' : 'mine';
  let rows;
  if (type === 'mine') {
    rows = await inviteRows('WHERE i.user_id=? AND i.status<>?', [req.user.id, '已取消']);
  } else {
    const ids = (await query(
      'SELECT invite_id FROM invite_applications WHERE user_id=? AND status<>?', [req.user.id, '已拒绝']
    )).map(r => r.invite_id);
    if (!ids.length) {
      // 再检查一对一私聊关联的邀约
      const pcInvites = await query('SELECT invite_id FROM private_chats WHERE partner_id=? OR owner_id=?', [req.user.id, req.user.id]);
      const pcIds = pcInvites.map(c => c.invite_id);
      if (!pcIds.length) return res.json([]);
      rows = await inviteRows(`WHERE i.id IN (${pcIds.map(() => '?').join(',')}) AND i.status<>'已取消'`, pcIds);
    } else {
      rows = await inviteRows(`WHERE i.id IN (${ids.map(() => '?').join(',')}) AND i.status<>'已取消'`, ids);
    }
  }
  res.json(rows.map(r => mapInvite(r, ctx, type === 'mine' ? 'mine' : 'joined', ctx.appMap[r.id] || null)));
});

// 邀约日历：返回我发起和我参与的邀约（所有状态）
router.get('/calendar', auth, async (req, res) => {
  const ctx = await context(req);
  const myRows = await inviteRows('WHERE i.user_id=? AND i.status<>?', [req.user.id, '已取消']);
  const apps = await query(
    'SELECT invite_id FROM invite_applications WHERE user_id=? AND status<>?', [req.user.id, '已拒绝']
  );
  const appIds = apps.map(a => a.invite_id);
  const joinedRows = appIds.length
    ? await inviteRows(`WHERE i.id IN (${appIds.map(() => '?').join(',')}) AND i.status<>'已取消'`, appIds)
    : [];
  // 一对一私聊
  const pcInvites = await query(
    'SELECT invite_id FROM private_chats WHERE owner_id=? OR partner_id=?', [req.user.id, req.user.id]
  );
  const pcIds = pcInvites.map(c => c.invite_id);
  let pcRows = [];
  if (pcIds.length) {
    pcRows = await inviteRows(`WHERE i.id IN (${pcIds.map(() => '?').join(',')}) AND i.status<>'已取消'`, pcIds);
  }
  const allRows = [...myRows, ...joinedRows, ...pcRows];
  const seen = new Set();
  const list = [];
  for (const r of allRows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const rel = Number(r.user_id) === Number(req.user.id) ? 'mine' : 'joined';
    list.push(mapInvite(r, ctx, rel, ctx.appMap[r.id] || null));
  }
  // 按日期分组
  const byDate = {};
  for (const inv of list) {
    const date = inv.time.slice(0, 10);
    if (!byDate[date]) byDate[date] = [];
    byDate[date].push(inv);
  }
  const entries = Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b));
  res.json({ list, byDate: entries.map(([date, items]) => ({ date, items })) });
});

router.get('/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const rows = await inviteRows('WHERE i.id=?', [id]);
  if (!rows.length) return res.status(404).json({ message: '邀约不存在' });
  const ctx = await context(req);
  const r = rows[0];
  const applied = ctx.appMap[id];
  const rel = Number(r.user_id) === Number(req.user.id) ? 'mine' : (applied ? 'joined' : 'other');
  const data = mapInvite(r, ctx, rel, applied || null);

  const members = r.group_id
    ? await query(
        `SELECT u.id,u.name,u.college,m.role FROM group_members m JOIN users u ON u.id=m.user_id
         WHERE m.group_id=? ORDER BY m.id`, [r.group_id]
      )
    : [];
  data.members = members;
  data.isOwner = Number(r.user_id) === Number(req.user.id);
  data.isOneToOne = !r.group_id;
  const pc = await one(
    'SELECT id FROM private_chats WHERE invite_id=? AND (owner_id=? OR partner_id=?) LIMIT 1',
    [id, req.user.id, req.user.id]
  );
  data.privateChatId = pc ? pc.id : null;
  if (pc && !data.isOwner) {
    data.relation = 'joined';
    data.appliedStatus = '已接受';
  }
  if (rel === 'mine') {
    data.applications = await query(
      `SELECT a.id,a.status,a.created_at,u.id AS user_id,u.name,u.college
       FROM invite_applications a JOIN users u ON u.id=a.user_id
       WHERE a.invite_id=? ORDER BY a.id DESC`, [id]
    );
  }
  res.json(data);
});

router.post('/', auth, blockSuspended, async (req, res) => {
  const { title, type, date, time, place, needCount, note, tags, groupType } = req.body || {};
  const t = String(title || '').trim();
  const p = String(place || '').trim();
  if (!t || !p || !date || !time) return res.status(400).json({ message: '请完整填写标题、日期、时间与集合地点' });
  // 人数：优先 needCount，兼容前端历史字段 count（缺省 2 = 一对一）
  const rawCount = needCount != null ? needCount : (req.body || {}).count;
  const n = Math.max(2, Math.min(20, Number(rawCount) || 2));
  const noteText = String(note || '').trim().slice(0, 255);
  const hit = await findSensitive(t + ' ' + p + ' ' + noteText);
  if (hit) return res.status(400).json({ message: '内容包含敏感词「' + hit + '」，请修改后再发布' });

  const startTime = `${date} ${time}:00`;
  const r = await query(
    `INSERT INTO invites (user_id,title,type,start_time,place,need_count,note,status,group_type)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [req.user.id, t, String(type || '其他'), startTime, p, n, noteText, '招募中', groupType === '长久' ? '长久' : '临时']
  );
  const inviteId = r.insertId;
  const tagList = Array.isArray(tags) && tags.length ? tags : ['其他'];
  for (const tag of tagList) {
    await query('INSERT IGNORE INTO invite_tags (invite_id,tag) VALUES (?,?)', [inviteId, tag]);
  }

  // 只找 1 个人（总人数 2）的邀约不建群，接受后直接一对一私聊
  if (n <= 2) {
    return res.json({ id: inviteId, groupId: null, oneToOne: true });
  }

  const g = await query(
    `INSERT INTO buddy_groups (name,type,announcement,activity,capacity,owner_id,invite_id,is_open)
     VALUES (?,?,?,?,?,?,?,1)`,
    [t, type || '其他', groupType === '长久' ? '长久群聊，活动结束后可继续保留' : '临时群聊，活动结束后解散',
      `${date} ${time} · ${p}`, n, req.user.id, inviteId]
  );
  await query('INSERT INTO group_members (group_id,user_id,role) VALUES (?,?,?)', [g.insertId, req.user.id, 'owner']);
  await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
    [g.insertId, req.user.id, '邀约已发布，等待其他同学加入。']);

  res.json({ id: inviteId, groupId: g.insertId });
});

router.post('/:id/accept', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const inv = await one('SELECT * FROM invites WHERE id=?', [id]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  if (inv.user_id === req.user.id) return res.status(400).json({ message: '不能接受自己发布的邀约' });
  if (inv.status !== '招募中') return res.status(400).json({ message: '该邀约已有同学接受或已取消' });
  if (inv.need_count > 2) return res.status(400).json({ message: '该邀约需要多人，请使用申请匹配' });
  const group = await one('SELECT id FROM buddy_groups WHERE invite_id=?', [id]);
  if (group) return res.status(400).json({ message: '该邀约需要多人，请使用申请匹配' });

  const exist = await one('SELECT * FROM private_chats WHERE invite_id=?', [id]);
  if (exist) return res.json({ chatId: exist.id, already: true });

  const created = await query(
    'INSERT INTO private_chats (invite_id,owner_id,partner_id) VALUES (?,?,?)',
    [id, inv.user_id, req.user.id]
  );
  await query("UPDATE invites SET status='已匹配' WHERE id=?", [id]);
  await notify(inv.user_id, '搭子', `${req.user.name} 接受了你的邀约「${inv.title}」`,
    '对方已接受邀约，直接进入一对一私聊沟通具体安排吧。', `#/pchat/${created.insertId}`);
  res.json({ chatId: created.insertId });
});

router.post('/:id/apply', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const inv = await one('SELECT * FROM invites WHERE id=?', [id]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  if (inv.user_id === req.user.id) return res.status(400).json({ message: '不能申请自己的邀约' });
  if (inv.status !== '招募中') return res.status(400).json({ message: '该邀约已停止招募' });
  const g1 = await one('SELECT id FROM buddy_groups WHERE invite_id=?', [id]);
  if (!g1) return res.status(400).json({ message: '该邀约为一对一搭子，请直接点击「接受邀约」' });
  const exist = await one('SELECT * FROM invite_applications WHERE invite_id=? AND user_id=?', [id, req.user.id]);
  if (exist) {
    if (exist.status === '已拒绝') {
      await query("UPDATE invite_applications SET status='待确认',created_at=NOW() WHERE id=?", [exist.id]);
    } else {
      return res.status(400).json({ message: '你已申请过该邀约' });
    }
  } else {
    await query('INSERT INTO invite_applications (invite_id,user_id) VALUES (?,?)', [id, req.user.id]);
  }
  await notify(inv.user_id, '搭子', `${req.user.name} 申请加入「${inv.title}」`,
    '请到邀约详情查看并确认，通过后将自动加入群聊。', `#/invite/${id}`);
  res.json({ ok: true });
});

router.post('/applications/:id/decision', auth, blockSuspended, async (req, res) => {
  const aid = Number(req.params.id);
  const action = req.body && req.body.action === 'reject' ? 'reject' : 'approve';
  const app = await one(
    `SELECT a.*, i.user_id AS owner_id, i.title, i.need_count, i.id AS invite_id
     FROM invite_applications a JOIN invites i ON i.id=a.invite_id WHERE a.id=?`, [aid]
  );
  if (!app) return res.status(404).json({ message: '申请不存在' });
  if (app.owner_id !== req.user.id) return res.status(403).json({ message: '只有发起人可以处理申请' });
  if (app.status !== '待确认') return res.status(400).json({ message: '该申请已处理' });

  let group = await one('SELECT * FROM buddy_groups WHERE invite_id=?', [app.invite_id]);
  if (action === 'reject') {
    await query("UPDATE invite_applications SET status='已拒绝',reviewed_at=NOW() WHERE id=?", [aid]);
    await notify(app.user_id, '搭子', `申请未通过：${app.title}`, '发起人暂时没有同意你的申请，可以看看其他邀约。', '#/plaza');
    return res.json({ ok: true });
  }
  if (!group) {
    const created = await query(
      `INSERT INTO buddy_groups (name,type,announcement,activity,capacity,owner_id,invite_id,is_open)
       VALUES (?,?,?,?,?,?,?,1)`,
      [app.title, '搭子', '活动群聊，报名通过后可进群沟通', '活动群聊', app.need_count, app.owner_id, app.invite_id]
    );
    await query("INSERT IGNORE INTO group_members (group_id,user_id,role) VALUES (?,?,'owner')", [created.insertId, app.owner_id]);
    group = { id: created.insertId, capacity: app.need_count };
  }
  const cnt = await one('SELECT COUNT(*) n FROM group_members WHERE group_id=?', [group.id]);
  if (cnt.n >= group.capacity) return res.status(400).json({ message: '群聊已满员' });

  await query("UPDATE invite_applications SET status='已通过',reviewed_at=NOW() WHERE id=?", [aid]);
  await query("INSERT IGNORE INTO group_members (group_id,user_id,role) VALUES (?,?,'member')", [group.id, app.user_id]);
  const applicant = await one('SELECT name FROM users WHERE id=?', [app.user_id]);
  const msg = await query(
    'INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
    [group.id, req.user.id, `${applicant.name} 已加入群聊`]
  );
  const full = await one('SELECT COUNT(*) n FROM group_members WHERE group_id=?', [group.id]);
  if (full.n >= group.capacity) {
    await query("UPDATE invites SET status='已匹配' WHERE id=?", [app.invite_id]);
  }
  emitGroup(group.id, 'group:new', {
    id: msg.insertId, group_id: group.id, user_id: req.user.id, user_name: req.user.name,
    content: `${applicant.name} 已加入群聊`, created_at: new Date().toISOString(), system: true
  });
  await notify(app.user_id, '搭子', `申请已通过：${app.title}`,
    '你已加入活动群聊，可以进群沟通具体安排。', `#/chat/${group.id}`);
  res.json({ ok: true, groupId: group.id });
});

// 发起人完成邀约
router.post('/:id/complete', auth, blockSuspended, async (req, res) => {
  const id = Number(req.params.id);
  const inv = await one('SELECT * FROM invites WHERE id=?', [id]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  if (inv.user_id !== req.user.id) return res.status(403).json({ message: '只有发起人可以完成邀约' });
  if (inv.status === '已取消') return res.status(400).json({ message: '已取消的邀约不能完成' });
  if (inv.status === '已完成') return res.status(400).json({ message: '该邀约已经标记完成' });
  await query("UPDATE invites SET status='已完成', completed_at=NOW() WHERE id=?", [id]);
  // 通知参与者可以评价了
  const members = inv.need_count > 2
    ? await query('SELECT user_id FROM group_members WHERE group_id=(SELECT id FROM buddy_groups WHERE invite_id=?)', [id])
    : await query('SELECT partner_id AS user_id FROM private_chats WHERE invite_id=?', [id]);
  for (const m of members) {
    if (m.user_id !== req.user.id) {
      await notify(m.user_id, '搭子', `邀约已完成：${inv.title}`,
        '活动结束啦！你可以去评价中心和搭子们互评一下吧。', '#/reviews');
    }
  }
  const group = await one('SELECT id FROM buddy_groups WHERE invite_id=?', [id]);
  if (group) {
    const msg = await query(
      'INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
      [group.id, req.user.id, `发起人已将本次邀约标记为完成，感谢大家参与！`]
    );
    emitGroup(group.id, 'group:new', {
      id: msg.insertId, group_id: group.id, user_id: req.user.id, user_name: req.user.name,
      content: `发起人已将本次邀约标记为完成，感谢大家参与！`, created_at: new Date().toISOString(), system: true
    });
  }
  res.json({ ok: true });
});

router.post('/:id/cancel', auth, async (req, res) => {
  const id = Number(req.params.id);
  const inv = await one('SELECT * FROM invites WHERE id=?', [id]);
  if (!inv) return res.status(404).json({ message: '邀约不存在' });
  if (inv.user_id !== req.user.id) return res.status(403).json({ message: '只有发起人可以取消邀约' });
  if (inv.status === '已完成') return res.status(400).json({ message: '已完成的邀约不能取消' });
  await query("UPDATE invites SET status='已取消' WHERE id=?", [id]);
  const group = await one('SELECT * FROM buddy_groups WHERE invite_id=?', [id]);
  if (group) {
    await query('UPDATE buddy_groups SET announcement=? WHERE id=?', ['邀约已取消，本群聊归档', group.id]);
    const msg = await query(
      'INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)',
      [group.id, req.user.id, '发起人已取消本次邀约，群聊归档。']
    );
    emitGroup(group.id, 'group:new', {
      id: msg.insertId, group_id: group.id, user_id: req.user.id, user_name: req.user.name,
      content: '发起人已取消本次邀约，群聊归档。', created_at: new Date().toISOString(), system: true
    });
    const members = await query('SELECT user_id FROM group_members WHERE group_id=? AND user_id<>?', [group.id, req.user.id]);
    for (const m of members) {
      await notify(m.user_id, '搭子', `邀约已取消：${inv.title}`, '发起人取消了本次活动，群聊已归档。', '#/messages');
    }
  }
  const chats = await query('SELECT * FROM private_chats WHERE invite_id=?', [id]);
  for (const c of chats) {
    const other = c.owner_id === req.user.id ? c.partner_id : c.owner_id;
    await notify(other, '搭子', `邀约已取消：${inv.title}`, '发起人取消了这次邀约。', '#/messages');
  }
  res.json({ ok: true });
});

// 消息相关接口加禁言检查
export default router;
