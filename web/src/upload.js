import api from './api';

export async function uploadImages(fileList, type = 'product') {
  const files = Array.from(fileList || []).slice(0, 6);
  if (!files.length) return [];
  const fd = new FormData();
  files.forEach(f => fd.append('files', f));
  const data = await api.post('/uploads?type=' + type, fd, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return data.paths;
}
