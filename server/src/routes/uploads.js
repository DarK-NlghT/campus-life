import { Router } from 'express';
import multer from 'multer';
import { auth } from '../auth.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 6 },
  fileFilter(req, file, cb) {
    if (/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持 jpg / png / gif / webp 图片'));
  }
});

const router = Router();

// 图片以 base64 形式返回，前端保存到数据库，避免依赖服务器磁盘
router.post('/', auth, upload.array('files', 6), (req, res) => {
  const paths = (req.files || []).map(
    f => `data:${f.mimetype};base64,${f.buffer.toString('base64')}`
  );
  res.json({ paths });
});

router.use((err, req, res, next) => {
  res.status(400).json({ message: err.message || '上传失败' });
});

export default router;
