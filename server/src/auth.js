import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { one } from './db.js';

const SECRET = process.env.JWT_SECRET || 'campus-life-secret-2026';

export function sign(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
}

export function verify(token) {
  return jwt.verify(token, SECRET);
}

export function publicUser(u) {
  if (!u) return null;
  let evidence = null;
  try { evidence = u.ban_evidence ? JSON.parse(u.ban_evidence) : null; } catch { evidence = null; }
  return {
    id: u.id,
    account: u.account,
    name: u.name,
    college: u.college,
    role: u.role,
    status: u.status,
    banUntil: u.ban_until || null,
    banReason: u.ban_reason || '',
    banEvidence: evidence,
    bio: u.bio || '',
    avatar: u.avatar || null
  };
}

export async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ message: '请先登录' });
  try {
    const payload = verify(token);
    const u = await one('SELECT * FROM users WHERE id=?', [payload.id]);
    if (!u) return res.status(401).json({ message: '账号不存在' });
    if (u.status === '永久封号') return res.status(403).json({ message: '该账号已被永久封禁' });
    req.user = u;
    next();
  } catch {
    res.status(401).json({ message: '登录状态已失效，请重新登录' });
  }
}

// 检查是否被临时禁言（只能用于消息相关接口）
export function checkSilence(req, res, next) {
  if (req.user && req.user.status === '临时禁用') {
    return res.status(403).json({ message: '你的账号已被禁言，暂时无法发送消息，请联系管理员申诉' });
  }
  next();
}

// 被临时禁用或永久封号的账号不能参与邀约与买卖
export function blockSuspended(req, res, next) {
  if (req.user && (req.user.status === '临时禁用' || req.user.status === '永久封号')) {
    return res.status(403).json({ message: '你的账号已被限制，暂时无法参与邀约或交易，请联系管理员申诉' });
  }
  next();
}

export function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: '仅管理员可访问' });
  }
  next();
}
