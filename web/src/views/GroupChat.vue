<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/messages')">← 返回消息</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <div v-else-if="!group" class="single"><div class="empty">群聊不存在或你没有访问权限</div></div>
    <template v-else>
      <div class="page-head" style="margin-top:6px">
        <div class="pt">{{ group.name }}</div>
        <div class="ps">{{ group.memberCount }} / {{ group.capacity }} 人 · {{ group.isOpen ? '对外开放' : '已关闭对外，仅成员可见' }}</div>
      </div>
      <div class="single tight">
        <div class="chat">
          <div class="chat-head">
            <span class="avatar">{{ group.name.charAt(0) }}</span>
            <div style="flex:1">
              <div style="font-weight:600">{{ group.name }}</div>
              <div class="tiny">{{ group.isOpen ? '对外开放' : '已关闭对外 · 仅成员可见' }} · {{ group.archived ? '邀约已结束 · 仅供查看' : '消息实时同步' }}</div>
            </div>
            <button class="btn btn-ghost btn-sm" @click="$router.push('/group/' + group.id)">群资料</button>
          </div>
          <div v-if="!group.isMember" class="lock-banner" style="margin-top:12px">
            <span>你不是本群成员，无法查看聊天记录。</span>
            <button class="btn btn-ghost btn-sm" @click="$router.push('/messages')">返回</button>
          </div>
          <div v-else class="chat-body" ref="bodyEl">
            <template v-if="messages.length">
              <div v-for="m in messages" :key="m.id" class="bubble" :class="m.user_id === auth.user.id ? 'me' : 'them'" @contextmenu.prevent="tryRecall(m)">
                <div class="tiny" v-if="m.user_id !== auth.user.id" style="opacity:.75;margin-bottom:2px">{{ m.user_name }}</div>
                <div :style="m.recalled ? 'color:#9AAFC4;font-style:italic' : ''">{{ m.recalled ? '消息已撤回' : m.content }}</div>
                <div class="t">{{ m.created_at }}</div>
                <div v-if="m.user_id === auth.user.id && !m.recalled && !group.archived && canRecall(m)" class="tool" @click.stop="tryRecall(m)">撤回</div>
              </div>
            </template>
            <div v-else class="empty">还没有消息，打个招呼吧</div>
          </div>
          <div v-if="group.archived" class="closed-note">
            <b>本次邀约已结束</b>，群聊已归档，只能查看历史消息，不能再发送。
          </div>
          <div v-else-if="group.isMember" class="composer">
            <input v-model.trim="text" placeholder="输入消息…" @keydown.enter.prevent="send">
            <button class="btn btn-primary" :disabled="sending" @click="send">发送</button>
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
import { connectSocket, getSocket } from '../socket';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';

const route = useRoute();
const auth = useAuth();
const ui = useUi();
const group = ref(null);
const messages = ref([]);
const text = ref('');
const sending = ref(false);
const loading = ref(true);
const bodyEl = ref(null);

const groupId = Number(route.params.id);
let socket = null;

async function scrollBottom() {
  await nextTick();
  if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight;
}

function formatMsg(m) {
  const full = String(m.created_at || '');
  return {
    id: m.id,
    user_id: Number(m.user_id),
    user_name: m.user_name,
    content: m.content,
    recalled: !!m.recalled,
    created_at: full.replace('T', ' ').slice(0, 16),
    ts: full
  };
}

// 仅自己发出、未撤回、且 2 分钟内的消息可撤回
function canRecall(m) {
  const t = new Date((m.ts || '').replace(' ', 'T')).getTime();
  return !!t && (Date.now() - t) < 120000;
}

async function load() {
  loading.value = true;
  try {
    group.value = await api.get('/groups/' + groupId);
    if (group.value.isMember) {
      const list = await api.get('/groups/' + groupId + '/messages');
      messages.value = list.map(formatMsg);
      scrollBottom();
    }
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function bindSocket() {
  socket = connectSocket();
  if (!socket) return;
  socket.emit('group:join', { groupId });
  socket.on('group:new', onNew);
  socket.on('group:update', onUpdate);
}

function onNew(m) {
  if (Number(m.group_id) !== groupId) return;
  if (!messages.value.some(x => x.id === Number(m.id))) {
    messages.value.push(formatMsg({ ...m, user_id: m.user_id, user_name: m.user_name }));
    scrollBottom();
  }
}

function onUpdate(m) {
  const target = messages.value.find(x => x.id === Number(m.id));
  if (target) target.recalled = true;
}

async function send() {
  if (!text.value) return;
  if (!socket) socket = connectSocket();
  sending.value = true;
  socket.emit('group:send', { groupId, content: text.value }, res => {
    sending.value = false;
    if (res && res.error) ui.toast(res.error);
    else text.value = '';
  });
}

function tryRecall(m) {
  if (m.user_id !== auth.user.id || m.recalled) return;
  if (group.value?.archived) { ui.toast('邀约已结束，无法撤回消息'); return; }
  if (!canRecall(m)) { ui.toast('发出超过 2 分钟的消息无法撤回'); return; }
  if (!confirm('撤回这条消息？')) return;
  if (!socket) socket = connectSocket();
  socket.emit('group:recall', { groupId, messageId: m.id }, res => {
    if (res && res.error) ui.toast(res.error);
  });
}

onMounted(async () => {
  await load();
  bindSocket();
});

onUnmounted(() => {
  if (socket) {
    socket.emit('group:leave', { groupId });
    socket.off('group:new', onNew);
    socket.off('group:update', onUpdate);
  }
});
</script>
