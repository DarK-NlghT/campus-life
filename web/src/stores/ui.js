import { defineStore } from 'pinia';

export const useUi = defineStore('ui', {
  state: () => ({ text: '', visible: false, timer: null }),
  actions: {
    toast(text) {
      this.text = text;
      this.visible = true;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.visible = false; }, 2400);
    }
  }
});
