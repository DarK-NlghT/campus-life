import { defineStore } from 'pinia';

// 未读消息：按具体会话记录（private:聊天id / group:群id / trade:会话id）
export const useChat = defineStore('chat', {
  state: () => ({ unread: {} }),
  getters: {
    privateCount: s => sumBy(s.unread, 'private:'),
    groupCount: s => sumBy(s.unread, 'group:'),
    tradeCount: s => sumBy(s.unread, 'trade:'),
    buddyChatCount: s => sumBy(s.unread, 'buddy:'),
    buddyTotal() { return this.privateCount + this.groupCount; },
    total() { return this.privateCount + this.groupCount + this.tradeCount + this.buddyChatCount; }
  },
  actions: {
    increase({ kind, id }) {
      if (!kind || !id) return;
      const key = kind + ':' + id;
      this.unread[key] = (this.unread[key] || 0) + 1;
    },
    count(key) {
      return this.unread[key] || 0;
    },
    clear(key) {
      if (this.unread[key] !== undefined) delete this.unread[key];
    },
    // 清除某个分类下所有会话（暂时保留给可能的批量已读场景）
    clearByKind(kind) {
      for (const k of Object.keys(this.unread)) {
        if (k.startsWith(kind + ':')) delete this.unread[k];
      }
    },
    clearAll() { this.unread = {}; }
  }
});

function sumBy(map, prefix) {
  let n = 0;
  for (const k of Object.keys(map)) if (k.startsWith(prefix)) n += map[k];
  return n;
}
