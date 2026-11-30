import api from './api';

async function compress(file) {
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= 200 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const max = 1280;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

// 压缩图片并返回 base64 data URL，用于头像等直接存数据库
export async function compressImage(file, maxWidth = 800, quality = 0.85) {
  if (!file.type.startsWith('image/')) throw new Error('只能上传图片');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('图片处理失败');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function uploadImages(fileList, type = 'product') {
  const files = Array.from(fileList || []).slice(0, 6);
  if (!files.length) return [];
  const prepared = [];
  for (const f of files) prepared.push(await compress(f));
  const fd = new FormData();
  prepared.forEach(f => fd.append('files', f));
  const data = await api.post('/uploads?type=' + type, fd, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return data.paths;
}
