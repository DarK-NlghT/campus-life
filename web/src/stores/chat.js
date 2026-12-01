import { defineStore } from 'pinia';

// 未读消息计数：一对一/群聊归入「搭子匹配」，二手沟通单独计
export const useChat = defineStore('chat', {
  state: () => ({ private: 0, group: 0, trade: 0 }),
  getters: {
    buddyTotal: s => s.private + s.group,
    total: s => s.private + s.group + s.trade
  },
  actions: {
    increase(kind) {
      if (kind === 'private') this.private += 1;
      else if (kind === 'group') this.group += 1;
      else if (kind === 'trade') this.trade += 1;
    },
    clearGroup() { this.private = 0; this.group = 0; },
    clearTrade() { this.trade = 0; },
    clearAll() { this.private = 0; this.group = 0; this.trade = 0; }
  }
});
