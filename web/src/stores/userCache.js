import { defineStore } from 'pinia';

// 全局用户资料缓存：头像 / 昵称。收到后端 user:update 广播后写入，
// 所有引用该缓存的头像组件会响应式刷新，实现“对方改头像我实时看到”。
export const useUserCache = defineStore('userCache', {
  state: () => ({
    users: {} // { [id]: { name, avatar } }
  }),
  actions: {
    set(id, data) {
      if (id == null || !data) return;
      const key = String(id);
      const prev = this.users[key] || {};
      this.users[key] = {
        name: data.name != null ? data.name : prev.name,
        avatar: data.avatar !== undefined ? data.avatar : prev.avatar
      };
    },
    get(id) {
      if (id == null) return null;
      return this.users[String(id)] || null;
    },
    // 从接口返回的用户列表批量写入缓存
    ingest(list, getId = u => u.id, getName = u => u.name, getAvatar = u => u.avatar) {
      if (!Array.isArray(list)) return;
      for (const u of list) {
        if (!u) continue;
        const id = getId(u);
        if (id != null) this.set(id, { name: getName(u), avatar: getAvatar(u) });
      }
    }
  }
});
