import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 15000 });

api.interceptors.request.use(config => {
  const token = sessionStorage.getItem('token');
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});

api.interceptors.response.use(
  res => res.data,
  err => {
    const msg = err.response?.data?.message || '网络异常，请稍后再试';
    if (err.response?.status === 401) {
      sessionStorage.removeItem('token');
      if (location.hash !== '#/login') location.hash = '#/login';
    }
    return Promise.reject(new Error(msg));
  }
);

export default api;
