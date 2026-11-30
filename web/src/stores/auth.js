import { defineStore } from 'pinia';
import api from '../api';

export const useAuth = defineStore('auth', {
  state: () => ({
    token: sessionStorage.getItem('token') || '',
    user: null,
    stats: {},
    tags: [],
    loaded: false
  }),
  actions: {
    async login(account, password) {
      const data = await api.post('/auth/login', { account, password });
      this.token = data.token;
      this.user = data.user;
      sessionStorage.setItem('token', data.token);
      await this.fetchMe();
      return data.user;
    },
    async register(payload) {
      const data = await api.post('/auth/register', payload);
      this.token = data.token;
      this.user = data.user;
      sessionStorage.setItem('token', data.token);
      await this.fetchMe();
      return data.user;
    },
    async fetchMe() {
      if (!this.token) return null;
      const data = await api.get('/auth/me');
      this.user = data.user;
      this.stats = data.stats;
      this.tags = data.tags;
      this.loaded = true;
      return data;
    },
    logout() {
      this.token = '';
      this.user = null;
      this.stats = {};
      this.tags = [];
      this.loaded = false;
      sessionStorage.removeItem('token');
    }
  }
});
