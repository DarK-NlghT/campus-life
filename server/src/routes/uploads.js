import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { auth } from '../auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.resolve(__dirname, '../uploads');
fs.mkdirSync(path.join(UPLOAD_DIR, 'products'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_DIR, 'reports'), { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const type = req.query.type === 'report' ? 'reports' : 'products';
    cb(null, path.join(UPLOAD_DIR, type));
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const name = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + ext;
    cb(null, name);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter(req, file, cb) {
    if (/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持 jpg / png / gif / webp 图片'));
  }
});

const router = Router();

router.post('/', auth, upload.array('files', 6), (req, res) => {
  const type = req.query.type === 'report' ? 'reports' : 'products';
  const paths = (req.files || []).map(f => `/uploads/${type}/${f.filename}`);
  res.json({ paths });
});

router.use((err, req, res, next) => {
  res.status(400).json({ message: err.message || '上传失败' });
});

export default router;
