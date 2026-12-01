import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import 'dotenv/config';
import { initDb, query } from './db.js';
import { setIO, broadcast } from './realtime.js';
import { initSocket } from './socket.js';
import authRoutes from './routes/auth.js';
import inviteRoutes from './routes/invites.js';
import groupRoutes from './routes/groups.js';
import productRoutes from './routes/products.js';
import tradeRoutes from './routes/trade.js';
import privateRoutes from './routes/private.js';
import buddyRoutes from './routes/buddies.js';
import reviewRoutes from './routes/reviews.js';
import messageRoutes from './routes/messages.js';
import adminRoutes from './routes/admin.js';
import uploadRoutes from './routes/uploads.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/products', productRoutes);
app.use('/api/trade', tradeRoutes);
app.use('/api/private', privateRoutes);
app.use('/api/buddies', buddyRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api', messageRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/uploads', uploadRoutes);

// 生产环境：同一个服务直接托管打包后的前端页面
const distDir = process.env.WEB_DIST || path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[server error]', err);
  res.status(500).json({ message: err.message || '服务器内部错误' });
});

setIO(io);
initSocket(io);

const PORT = Number(process.env.PORT || 3000);

// 临时禁用到期自动解封
async function unbanExpired() {
  try {
    const rows = await query(
      "SELECT id,name,avatar FROM users WHERE status='临时禁用' AND ban_until IS NOT NULL AND ban_until <= NOW()"
    );
    if (!rows.length) return;
    const ids = rows.map(r => r.id);
    const marks = ids.map(() => '?').join(',');
    await query(`UPDATE users SET status='正常', ban_until=NULL, ban_reason='', ban_evidence=NULL WHERE id IN (${marks})`, ids);
    for (const r of rows) {
      broadcast('user:update', { id: r.id, name: r.name, avatar: r.avatar || null, status: '正常', banUntil: null, banReason: '', banEvidence: null });
    }
  } catch (e) { /* 忽略轮询错误 */ }
}

initDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log('校园生活助手后端已启动: http://localhost:' + PORT);
    });
    unbanExpired();
    setInterval(unbanExpired, 60000);
  })
  .catch(err => {
    console.error('数据库初始化失败：', err.message);
    process.exit(1);
  });
