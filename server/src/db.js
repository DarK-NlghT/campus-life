import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

const DB = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'campus_life'
};

function baseOptions() {
  const opt = {
    host: DB.host,
    port: DB.port,
    user: DB.user,
    password: DB.password
  };
  if (String(process.env.DB_SSL || '').toLowerCase() === 'true') {
    opt.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: false };
  }
  return opt;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    account VARCHAR(32) NOT NULL UNIQUE,
    password VARCHAR(100) NOT NULL,
    name VARCHAR(32) NOT NULL,
    college VARCHAR(64) NOT NULL DEFAULT '信息工程学院',
    role ENUM('user','admin') NOT NULL DEFAULT 'user',
    status ENUM('正常','临时禁用','永久封号') NOT NULL DEFAULT '正常',
    ban_until DATETIME NULL,
    ban_reason VARCHAR(200) NOT NULL DEFAULT '',
    bio VARCHAR(255) NOT NULL DEFAULT '',
    avatar MEDIUMTEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_role (role)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_tags (
    user_id INT NOT NULL,
    tag VARCHAR(16) NOT NULL,
    PRIMARY KEY (user_id, tag)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS invites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(80) NOT NULL,
    type VARCHAR(16) NOT NULL,
    start_time DATETIME NOT NULL,
    place VARCHAR(80) NOT NULL,
    need_count INT NOT NULL DEFAULT 2,
    note VARCHAR(255) NOT NULL DEFAULT '',
    status ENUM('招募中','待确认','已匹配','已取消','已完成') NOT NULL DEFAULT '招募中',
    group_type ENUM('临时','长久') NOT NULL DEFAULT '临时',
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user (user_id),
    KEY idx_time (start_time)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS invite_tags (
    invite_id INT NOT NULL,
    tag VARCHAR(16) NOT NULL,
    PRIMARY KEY (invite_id, tag)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS invite_applications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invite_id INT NOT NULL,
    user_id INT NOT NULL,
    status ENUM('待确认','已通过','已拒绝') NOT NULL DEFAULT '待确认',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    UNIQUE KEY uk_invite_user (invite_id, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS buddy_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    type VARCHAR(16) NOT NULL DEFAULT '搭子',
    announcement VARCHAR(255) NOT NULL DEFAULT '',
    activity VARCHAR(120) NOT NULL DEFAULT '',
    capacity INT NOT NULL DEFAULT 6,
    owner_id INT NOT NULL,
    invite_id INT NULL,
    is_open TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_owner (owner_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS group_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    group_id INT NOT NULL,
    user_id INT NOT NULL,
    role ENUM('owner','member') NOT NULL DEFAULT 'member',
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_group_user (group_id, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS group_join_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    group_id INT NOT NULL,
    user_id INT NOT NULL,
    status ENUM('待审批','已通过','已拒绝') NOT NULL DEFAULT '待审批',
    reviewed_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    UNIQUE KEY uk_group_user (group_id, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS group_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    group_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    recalled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_group (group_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS trade_conversations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    buyer_id INT NOT NULL,
    seller_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_product_buyer (product_id, buyer_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS trade_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    conversation_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    recalled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_convo (conversation_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL,
    title VARCHAR(80) NOT NULL,
    category VARCHAR(32) NOT NULL,
    price DECIMAL(10,2) NOT NULL DEFAULT 0,
    cond VARCHAR(16) NOT NULL DEFAULT '九成新',
    description VARCHAR(500) NOT NULL DEFAULT '',
    pickup VARCHAR(32) NOT NULL DEFAULT '3号驿站',
    status ENUM('在售','已售出','已下架') NOT NULL DEFAULT '在售',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_seller (seller_id),
    KEY idx_cat (category)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS product_images (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    path MEDIUMTEXT NOT NULL,
    sort INT NOT NULL DEFAULT 0,
    KEY idx_product (product_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS favorites (
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, product_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS product_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(300) NOT NULL,
    reply VARCHAR(300) NOT NULL DEFAULT '',
    replied_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_product (product_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    buyer_id INT NOT NULL,
    seller_id INT NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    pickup VARCHAR(32) NOT NULL,
    status ENUM('待自提','已完成','已取消') NOT NULL DEFAULT '待自提',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invite_id INT NOT NULL,
    reviewer_id INT NOT NULL,
    reviewee_id INT NOT NULL,
    punctual TINYINT NOT NULL,
    feeling TINYINT NOT NULL,
    promise TINYINT NOT NULL,
    note VARCHAR(300) NOT NULL DEFAULT '',
    status ENUM('未生效','已生效') NOT NULL DEFAULT '未生效',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_reviewee (reviewee_id),
    KEY idx_reviewer (reviewer_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS private_chats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invite_id INT NOT NULL,
    owner_id INT NOT NULL,
    partner_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_invite_partner (invite_id, partner_id),
    KEY idx_owner (owner_id),
    KEY idx_partner (partner_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS private_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    chat_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    recalled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_chat (chat_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    category VARCHAR(16) NOT NULL DEFAULT '系统',
    title VARCHAR(120) NOT NULL,
    content VARCHAR(500) NOT NULL DEFAULT '',
    link VARCHAR(120) NOT NULL DEFAULT '',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user (user_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reporter_id INT NOT NULL,
    target_type VARCHAR(16) NOT NULL,
    target_id INT NOT NULL,
    target_title VARCHAR(120) NOT NULL,
    reason VARCHAR(32) NOT NULL,
    description VARCHAR(500) NOT NULL,
    status ENUM('待处理','已同意','已驳回') NOT NULL DEFAULT '待处理',
    opinion VARCHAR(300) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS report_images (
    id INT AUTO_INCREMENT PRIMARY KEY,
    report_id INT NOT NULL,
    path MEDIUMTEXT NOT NULL,
    KEY idx_report (report_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS appeals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(32) NOT NULL,
    reason VARCHAR(300) NOT NULL,
    status ENUM('待处理','已同意','已驳回') NOT NULL DEFAULT '待处理',
    opinion VARCHAR(300) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS sensitive_words (
    id INT AUTO_INCREMENT PRIMARY KEY,
    word VARCHAR(32) NOT NULL UNIQUE,
    type ENUM('违规词','广告词') NOT NULL DEFAULT '违规词',
    status ENUM('启用','禁用') NOT NULL DEFAULT '启用',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(32) NOT NULL UNIQUE,
    sort INT NOT NULL DEFAULT 1,
    status ENUM('启用','停用') NOT NULL DEFAULT '启用'
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS buddy_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    requester_id INT NOT NULL,
    target_id INT NOT NULL,
    status ENUM('待同意','已同意','已拒绝') NOT NULL DEFAULT '待同意',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME NULL,
    UNIQUE KEY uk_pair (requester_id, target_id),
    KEY idx_target (target_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS buddy_chats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_a INT NOT NULL,
    user_b INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_pair (user_a, user_b)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS buddy_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    chat_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(500) NOT NULL,
    recalled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_chat (chat_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
];

let pool;

export async function initDb() {
  const conn = await mysql.createConnection(baseOptions());
  const [exists] = await conn.query('SHOW DATABASES LIKE ?', [DB.database]);
  if (!exists.length) {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`
    );
  }
  await conn.end();

  pool = mysql.createPool({
    ...baseOptions(),
    database: DB.database,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL || 10),
    dateStrings: true,
    charset: 'utf8mb4'
  });

  for (const sql of SCHEMA) await pool.query(sql);
  await migrate();
  await seed();
}

// 对已有表做字段补齐（生产环境数据库不会因为 CREATE TABLE IF NOT EXISTS 自动加新列）
async function migrate() {
  const cols = await query('SHOW COLUMNS FROM users');
  const colNames = new Set(cols.map(c => c.Field));
  if (!colNames.has('avatar')) {
    try { await pool.query('ALTER TABLE users ADD COLUMN avatar MEDIUMTEXT NULL AFTER bio'); } catch {}
  }
  const icols = await query('SHOW COLUMNS FROM invites');
  const iNames = new Set(icols.map(c => c.Field));
  if (!iNames.has('completed_at')) {
    try { await pool.query('ALTER TABLE invites ADD COLUMN completed_at DATETIME NULL AFTER group_type'); } catch {}
  }
  // 扩充 ENUM status 值
  try {
    await pool.query("ALTER TABLE invites MODIFY COLUMN status ENUM('招募中','待确认','已匹配','已取消','已完成') NOT NULL DEFAULT '招募中'");
  } catch {}
  // 评价允许不关联具体邀约（历史搭子匿名评价）
  try {
    await pool.query('ALTER TABLE reviews MODIFY COLUMN invite_id INT NULL');
  } catch {}

  // 证据/商品图片存 base64，旧库列可能是 VARCHAR(255) 导致截断图裂
  for (const t of ['report_images', 'product_images']) {
    try {
      const cur = await query("SHOW COLUMNS FROM " + t + " LIKE 'path'");
      const curType = String(cur[0]?.Type || '');
      console.warn(`[migrate] ${t}.path 当前列类型: ${curType}`);
      if (!/^(mediumtext|longtext|text)/i.test(curType)) {
        await pool.query('ALTER TABLE ' + t + ' MODIFY COLUMN path MEDIUMTEXT NOT NULL');
        console.warn(`[migrate] 已将 ${t}.path 扩充为 MEDIUMTEXT（修复图片截断）`);
      } else {
        console.warn(`[migrate] ${t}.path 已是大文本类型，无需修改`);
      }
    } catch (e) {
      console.warn(`[migrate] 扩充 ${t}.path 失败（图片可能仍显示异常）:`, e.message);
    }
  }

  // 临时禁用的到期时间与原因
  if (!colNames.has('ban_until')) {
    try { await pool.query('ALTER TABLE users ADD COLUMN ban_until DATETIME NULL AFTER status'); } catch {}
    try { await pool.query("ALTER TABLE users ADD COLUMN ban_reason VARCHAR(200) NOT NULL DEFAULT '' AFTER ban_until"); } catch {}
  }
  // 封禁证据图片（base64 data URL 数组 JSON 序列化）
  if (!colNames.has('ban_evidence')) {
    try { await pool.query('ALTER TABLE users ADD COLUMN ban_evidence MEDIUMTEXT NULL AFTER ban_reason'); } catch {}
  }

  // 历史数据对账：最新一条申诉已通过，但账号仍处于临时禁用的，恢复为正常
  // （旧版本申诉接口只更新申诉表、未解封账号，这里一次性修正）
  try {
    const r = await query(
      `UPDATE users u
       JOIN (
         SELECT a.user_id, a.status
         FROM appeals a
         JOIN (SELECT user_id, MAX(id) AS mid FROM appeals GROUP BY user_id) t ON t.mid=a.id
       ) la ON la.user_id=u.id
       SET u.status='正常', u.ban_until=NULL, u.ban_reason='', u.ban_evidence=NULL
       WHERE u.status='临时禁用' AND la.status='已同意'`
    );
    const n = r && r.affectedRows ? r.affectedRows : 0;
    if (n) console.warn(`[migrate] 已恢复 ${n} 个申诉通过但仍被禁用的账号`);
  } catch (e) {
    console.warn('[migrate] 申诉状态对账失败:', e.message);
  }

  // 私聊 / 二手 / 历史搭子消息支持撤回（群消息表已有该列）
  for (const t of ['private_messages', 'trade_messages', 'buddy_messages']) {
    try {
      const tc = await query('SHOW COLUMNS FROM ' + t);
      if (!tc.some(c => c.Field === 'recalled')) {
        await pool.query('ALTER TABLE ' + t + ' ADD COLUMN recalled TINYINT(1) NOT NULL DEFAULT 0');
      }
    } catch {}
  }
}

export function db() {
  if (!pool) throw new Error('数据库尚未初始化');
  return pool;
}

export async function query(sql, params = []) {
  const [rows] = await db().query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function seed() {
  const row = await one('SELECT COUNT(*) AS n FROM users');
  if (row && row.n > 0) return;

  const pwd = bcrypt.hashSync('123456', 10);
  const users = [
    ['20244590', pwd, '周振阳', '信息工程学院', 'user'],
    ['20244591', pwd, '林晓', '信息工程学院', 'user'],
    ['20244592', pwd, '王浩', '计算机学院', 'user'],
    ['20244593', pwd, '李悦', '外国语学院', 'user'],
    ['20244585', pwd, '管理员', '信息中心', 'admin']
  ];
  for (const u of users) {
    await query('INSERT INTO users (account,password,name,college,role) VALUES (?,?,?,?,?)', u);
  }
  const tagMap = { 1: ['干饭', '自习', '早睡'], 2: ['自习', '跑步'], 3: ['球类', '社牛'], 4: ['自习', '干饭'] };
  for (const [uid, tags] of Object.entries(tagMap)) {
    for (const t of tags) await query('INSERT INTO user_tags (user_id,tag) VALUES (?,?)', [uid, t]);
  }

  await query("UPDATE users SET bio='常去自习、偶尔打球，找安静一点的搭子。' WHERE account='20244590'");
  await query("UPDATE users SET bio='喜欢约晨跑和自习，时间比较准。' WHERE account='20244591'");

  const invites = [
    [1, '晚饭找干饭搭子', '干饭', '2026-12-01 18:00:00', '三食堂一楼', 3, '希望安静一点，不聊天', '招募中', '临时', ['干饭', '早睡']],
    [1, '操场晨跑结伴', '跑步健身', '2026-12-02 07:00:00', '东操场', 3, '跑三公里左右，节奏适中', '招募中', '长久', ['跑步', '认人']],
    [2, '图书馆自习组队', '自习', '2026-12-02 19:00:00', '逸夫图书馆', 4, '期末周一起打卡自习', '招募中', '长久', ['自习', '早睡']],
    [2, '羽毛球双打缺一人', '球类', '2026-12-03 16:00:00', '体育馆 2 号场', 2, '有拍可借，水平不限', '招募中', '临时', ['球类', '社牛']],
    [3, '周末近郊骑行结伴', '跑步健身', '2026-12-05 09:00:00', '学校东门集合', 3, '单程约 15 公里，带好水杯和头盔', '招募中', '长久', ['跑步', '认人']],
    [4, '考研自习室打卡组队', '自习', '2026-12-04 08:30:00', '逸夫图书馆 3 楼', 4, '早八打卡，互相监督不缺席', '招募中', '长久', ['自习', '早睡']]
  ];
  for (const it of invites) {
    const r = await query(
      'INSERT INTO invites (user_id,title,type,start_time,place,need_count,note,status,group_type) VALUES (?,?,?,?,?,?,?,?,?)',
      it.slice(0, 9)
    );
    for (const t of it[9]) await query('INSERT INTO invite_tags (invite_id,tag) VALUES (?,?)', [r.insertId, t]);
  }

  const groups = [
    ['晚饭找干饭搭子', '干饭', '临时群聊，活动结束后解散', '2026-12-01 18:00 · 三食堂一楼', 3, 1, 1, 1],
    ['操场夜跑搭子群', '跑步', '19:30 操场三号门集合，慢跑 3km，跑后拉伸 10 分钟。', '2026-12-02 07:00 · 东操场', 6, 1, null, 1],
    ['校园拼车通勤群', '拼车', '周末回家、假期返校拼车结伴，顺路同行分摊车费。', '周末 · 学校东门集合', 8, 3, null, 1],
    ['周三自习打卡群', '自习', '期末周组队图书馆打卡，互相监督不划水。', '每周三 · 逸夫图书馆', 12, 2, null, 1],
    ['羽毛球爱好者小群', '球类', '每周约 2 到 3 次打球，水平不限，缺人时在群里喊。', '每周 · 体育馆', 16, 3, null, 1],
    ['干饭摸鱼小队', '干饭', '食堂拼饭、探店结伴，饭点准时集合。', '每天饭点 · 各食堂', 20, 4, null, 1]
  ];
  for (const g of groups) {
    const r = await query(
      'INSERT INTO buddy_groups (name,type,announcement,activity,capacity,owner_id,invite_id,is_open) VALUES (?,?,?,?,?,?,?,?)',
      g
    );
    const gid = r.insertId;
    const membersByGroup = {
      1: [[1, 'owner'], [2, 'member']],
      2: [[1, 'owner'], [2, 'member'], [3, 'member']],
      3: [[3, 'owner'], [1, 'member']],
      4: [[2, 'owner'], [4, 'member']],
      5: [[3, 'owner'], [4, 'member']],
      6: [[4, 'owner'], [1, 'member'], [2, 'member']]
    };
    for (const [uid, role] of membersByGroup[gid]) {
      await query('INSERT INTO group_members (group_id,user_id,role) VALUES (?,?,?)', [gid, uid, role]);
    }
  }

  const msgs = [
    [1, 2, '今晚三食堂见，六点可以吗？'],
    [1, 1, '可以，我到时候直接过去。'],
    [2, 3, '明晚 21:00 操场见？我带水。'],
    [2, 1, '好，我提前十分钟到，穿深灰外套。'],
    [4, 4, '今天自习打卡，人齐了'],
    [6, 2, '明天中午一食堂拼饭，有人吗？']
  ];
  for (const m of msgs) {
    await query('INSERT INTO group_messages (group_id,user_id,content) VALUES (?,?,?)', m);
  }

  await query("INSERT IGNORE INTO invite_applications (invite_id,user_id,status,reviewed_at) VALUES (1,2,'已通过',NOW())");

  // 为「需要多人」的邀约补齐活动群聊，避免旧数据没有群可进
  const linkedGroups = [
    [2, '操场晨跑结伴', '跑步健身', 3, 1, '2026-12-02 07:00 · 东操场'],
    [3, '图书馆自习组队', '自习', 4, 2, '2026-12-02 19:00 · 逸夫图书馆'],
    [5, '周末近郊骑行结伴', '跑步健身', 3, 3, '2026-12-05 09:00 · 学校东门'],
    [6, '考研自习室打卡组队', '自习', 4, 4, '2026-12-04 08:30 · 逸夫图书馆 3 楼']
  ];
  for (const [inviteId, name, type, capacity, ownerId, activity] of linkedGroups) {
    const exist = await one('SELECT id FROM buddy_groups WHERE invite_id=?', [inviteId]);
    if (exist) continue;
    const g = await query(
      `INSERT INTO buddy_groups (name,type,announcement,activity,capacity,owner_id,invite_id,is_open)
       VALUES (?,?,?,?,?,?,?,1)`,
      [name, type, '活动群聊，报名通过后可进群沟通', activity, capacity, ownerId, inviteId]
    );
    await query("INSERT IGNORE INTO group_members (group_id,user_id,role) VALUES (?,?,'owner')", [g.insertId, ownerId]);
  }

  const products = [
    [2, '《数据结构》教材', '书籍教材', 18, '九成新', '无笔记划线，附赠课后习题答案。', '3号驿站', '在售'],
    [3, '蓝牙耳机（九成新）', '电子数码', 45, '九成新', '续航正常，配对稳定，附充电仓。', '食堂门口', '在售'],
    [4, '宿舍收纳盒（大号）', '生活用品', 8, '八成新', '可叠放，整理书本与杂物。', '图书馆北门', '在售'],
    [3, '羽毛球拍（一副）', '运动器材', 25, '八成新', '碳素拍，已拉 24 磅线。', '3号驿站', '已售出'],
    [1, '《高等数学》教材（第七版）', '书籍教材', 20, '九成新', '上册，少量笔记，课后题未做，附赠公式手册。', '3号驿站', '在售'],
    [2, '四级真题卷（含解析）', '书籍教材', 12, '八成新', '近五年真题，听力部分已做，解析完整。', '图书馆北门', '在售'],
    [4, '护眼台灯（可折叠）', '生活用品', 25, '九成新', '三档调光，USB 供电，宿舍书桌适用。', '食堂门口', '在售'],
    [3, '乒乓球拍（直拍）', '运动器材', 30, '八成新', '双面反胶，含拍套，击球手感稳。', '3号驿站', '在售']
  ];
  for (const p of products) {
    await query(
      'INSERT INTO products (seller_id,title,category,price,cond,description,pickup,status) VALUES (?,?,?,?,?,?,?,?)',
      p
    );
  }

  await query('INSERT INTO product_questions (product_id,user_id,content,reply,replied_at) VALUES (1,1,?,?,NOW())',
    ['请问教材上有没有做笔记？书页完整吗？', '有少量课堂笔记，书页完整，不影响使用。']);
  await query('INSERT INTO product_questions (product_id,user_id,content) VALUES (3,1,?)',
    ['请问收纳盒一共有几个？尺寸多大？']);
  await query('INSERT INTO favorites (user_id,product_id) VALUES (1,2)');

  await query('INSERT INTO reviews (invite_id,reviewer_id,reviewee_id,punctual,feeling,promise,note,status) VALUES (3,2,1,5,4,5,?,?)',
    ['跑得挺舒服，配速合适，下次还约。', '已生效']);
  await query('INSERT INTO reviews (invite_id,reviewer_id,reviewee_id,punctual,feeling,promise,note,status) VALUES (2,3,1,4,4,5,?,?)',
    ['安静自习，效率很高。', '已生效']);
  await query('INSERT INTO reviews (invite_id,reviewer_id,reviewee_id,punctual,feeling,promise,note,status) VALUES (2,1,2,5,3,4,?,?)',
    ['吃饭节奏可以，希望多聊一点。', '未生效']);

  const notifies = [
    [1, '评价', '王浩 给了你新评价', '对方提交了本次自习搭子的评价，综合 4.5 分，匿名明细不可见。', '#/reviews', 0],
    [1, '交易', '你发布的《高等数学》教材已售出', '买家已确认意向，请在 3 日内到 3号驿站 配合线下交接。', '#/my/trade', 0],
    [1, '群聊', '操场上夜跑搭子群有新消息', '王浩：明晚 21:00 操场见？我带水。', '#/messages', 1],
    [2, '群聊', '周振阳 申请加入 周三自习打卡群', '请前往群资料审批加入申请。', '#/group/4', 0]
  ];
  for (const n of notifies) {
    await query('INSERT INTO notifications (user_id,category,title,content,link,is_read) VALUES (?,?,?,?,?,?)', n);
  }

  const reports = [
    [2, 'invite', 1, '邀约 · 晚饭找干饭搭子', '信息不实', '发帖人描述与实际不符，评论区还发了外部拼单群二维码，担心引流到校外交易。', '待处理'],
    [3, 'product', 6, '商品 · 四级真题卷（含解析）', '不文明言论', '咨询成色时被卖家言语冒犯，截图保留了不文明发言，请求后台处理。', '待处理'],
    [4, 'product', 1, '商品 · 《数据结构》教材', '价格与描述不符', '卖家标九成新，收到后发现内页多处涂黑，与描述差距较大。', '已驳回']
  ];
  for (const r of reports) {
    await query(
      'INSERT INTO reports (reporter_id,target_type,target_id,target_title,reason,description,status) VALUES (?,?,?,?,?,?,?)',
      r
    );
  }

  await query('INSERT INTO appeals (user_id,type,reason,status) VALUES (3,?,?,?)',
    ['禁言申诉', '对处罚结果有异议', '待处理']);
  await query('INSERT INTO appeals (user_id,type,reason,status) VALUES (4,?,?,?)',
    ['二手交易申诉', '商品未按时发货', '已驳回']);

  const words = [
    ['代刷选课', '违规词'], ['虚假诈骗信息', '广告词'], ['刷单兼职', '广告词'],
    ['校外交易', '违规词'], ['加微信', '广告词'], ['办证', '违规词']
  ];
  for (const w of words) {
    await query('INSERT INTO sensitive_words (word,type,status) VALUES (?,?,?)', [w[0], w[1], '启用']);
  }

  const cats = ['书籍教材', '电子数码', '生活用品', '运动器材', '其他'];
  for (let i = 0; i < cats.length; i++) {
    await query('INSERT INTO categories (name,sort,status) VALUES (?,?,?)', [cats[i], i + 1, '启用']);
  }
}
