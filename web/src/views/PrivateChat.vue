<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/messages')">← 返回消息</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <template v-else-if="chat">
      <div class="page-head" style="margin-top:6px">
        <div class="pt">一对一搭子私聊</div>
        <div class="ps">{{ chat.title }} · 与 {{ chat.peer.name }} · {{ chat.place }}</div>
      </div>
      <div class="single tight">
        <div class="chat">
          <div class="chat-head">
            <span class="avatar">{{ chat.peer.name.charAt(0) }}</span>
            <div style="flex:1">
              <div style="font-weight:600">{{ chat.peer.name }}</div>
              <div class="tiny">{{ chat.peer.college }} · 一对一私聊 · 实时同步</div>
            </div>
            <button class="btn btn-ghost btn-sm" @click="$router.push('/invite/' + chat.inviteId)">查看邀约</button>
          </div>
          <div class="chat-body" ref="bodyEl">
            <div v-for="m in messages" :key="m.id" class="bubble" :class="m.userId === auth.user.id ? 'me' : 'them'">
              <div class="tiny" v-if="m.userId !== auth.user.id" style="opacity:.75;margin-bottom:2px">{{ m.userName }}</div>
              <div>{{ m.content }}</div>
              <div class="t">{{ m.createdAt }}</div>
            </div>
            <div v-if="!messages.length" class="empty">你们已互相匹配，发条消息约时间地点吧</div>
          </div>
          <div class="composer">
            <input v-model.trim="text" placeholder="输入消息…" @keydown.enter.prevent="send">
            <button class="btn btn-primary" @click="send">发送</button>
          </div>
        </div>
      </div>
    </template>
  </main>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import api from '../api';
import { connectSocket } from '../socket';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';

const route = useRoute();
const auth = useAuth();
const ui = useUi();
const chat = ref(null);
const messages = ref([]);
const text = ref('');
const loading = ref(true);
const bodyEl = ref(null);
const chatId = Number(route.params.id);
let socket = null;

function normalize(m) {
  return {
    id: Number(m.id) || Number(m.createdAt),
    userId: Number(m.userId ?? m.user_id),
    userName: m.userName || m.user_name,
    content: m.content,
    createdAt: String(m.createdAt || m.created_at || '').replace('T', ' ').slice(0, 16)
  };
}

async function scrollBottom() {
  await nextTick();
  if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight;
}

async function load() {
  loading.value = true;
  try {
    const data = await api.get('/private/' + chatId);
    chat.value = data;
    messages.value = data.messages.map(normalize);
    scrollBottom();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function bindSocket() {
  socket = connectSocket();
  if (!socket) return;
  socket.emit('private:join', { chatId });
  socket.on('private:new', m => {
    if (Number(m.chat_id) !== chatId) return;
    if (messages.value.some(x => x.id === Number(m.id))) return;
    messages.value.push(normalize({ ...m, user_name: m.user_name }));
    scrollBottom();
  });
}

function send() {
  if (!text.value) return;
  if (!socket) socket = connectSocket();
  socket.emit('private:send', { chatId, content: text.value }, res => {
    if (res && res.error) ui.toast(res.error);
    else text.value = '';
  });
}

onMounted(async () => {
  await load();
  bindSocket();
});

onUnmounted(() => {
  if (socket) {
    socket.emit('private:leave', { chatId });
    socket.off('private:new');
  }
});
</script>
