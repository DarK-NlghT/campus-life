<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/messages')">← 返回消息</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <template v-else-if="convo">
      <div class="page-head" style="margin-top:6px">
        <div class="pt">买卖沟通</div>
        <div class="ps">{{ convo.title }} · {{ convo.peerName }} · ¥{{ convo.price.toFixed(2) }}</div>
      </div>
      <div class="single tight">
        <div class="chat">
          <div class="chat-head">
            <span class="avatar">商</span>
            <div style="flex:1">
              <div style="font-weight:600">{{ convo.title }}</div>
              <div class="tiny">{{ convo.role === 'buyer' ? '你是买家' : '你是卖家' }} · 仅买卖双方可见 · 实时同步</div>
            </div>
            <button class="btn btn-ghost btn-sm" @click="$router.push('/product/' + convo.productId)">查看商品</button>
          </div>
          <div v-if="convo.role === 'seller' && !convo.closed" class="row between" style="margin-top:12px">
            <span class="tiny">当前价格 ¥{{ convo.price.toFixed(2) }} · 商品{{ convo.productStatus }}</span>
            <button class="btn btn-outline btn-sm" @click="showPrice = true">改价格</button>
          </div>
          <div class="chat-body" ref="bodyEl">
            <div v-for="m in messages" :key="m.id + '-' + m.created_at" class="bubble" :class="m.user_id === auth.user.id ? 'me' : 'them'" @contextmenu.prevent="tryRecall(m)">
              <div class="tiny" v-if="m.user_id !== auth.user.id" style="opacity:.75;margin-bottom:2px">{{ m.user_name }}</div>
              <div :style="m.recalled ? 'color:#9AAFC4;font-style:italic' : ''">{{ m.recalled ? '消息已撤回' : m.content }}</div>
              <div class="t">{{ m.created_at }}</div>
              <div v-if="m.user_id === auth.user.id && !m.recalled && !convo.closed && canRecall(m)" class="tool" @click.stop="tryRecall(m)">撤回</div>
            </div>
            <div v-if="!messages.length" class="empty">还没有消息</div>
          </div>
          <div v-if="convo.closed" class="closed-note">
            <b>本次交易已结束</b>，聊天已归档，只能查看历史消息，不能再发送。
          </div>
          <div v-else class="composer">
            <input v-model.trim="text" placeholder="输入消息…" @keydown.enter.prevent="send">
            <button class="btn btn-primary" @click="send">发送</button>
          </div>
        </div>
      </div>

      <div v-if="showPrice" class="modal-mask" @click.self="showPrice = false">
        <div class="modal">
          <h3>修改商品价格</h3>
          <div class="field" style="margin-top:14px">
            <label>新价格（元）</label>
            <input v-model.number="newPrice" type="number" min="0" step="0.01">
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" @click="showPrice = false">取消</button>
            <button class="btn btn-primary" @click="changePrice">确认改价</button>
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
const convo = ref(null);
const messages = ref([]);
const text = ref('');
const loading = ref(true);
const showPrice = ref(false);
const newPrice = ref(0);
const bodyEl = ref(null);
const convoId = Number(route.params.id);
let socket = null;

function normalize(m) {
  const full = String(m.created_at || '');
  return {
    id: Number(m.id) || Number(m.created_at),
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

function tryRecall(m) {
  if (m.user_id !== auth.user.id || m.recalled) return;
  if (convo.value?.closed) { ui.toast('交易已结束，无法撤回消息'); return; }
  if (!canRecall(m)) { ui.toast('发出超过 2 分钟的消息无法撤回'); return; }
  if (!confirm('撤回这条消息？')) return;
  if (!socket) socket = connectSocket();
  socket.emit('trade:recall', { conversationId: convoId, messageId: m.id }, res => {
    if (res && res.error) ui.toast(res.error);
  });
}

function onUpdate(m) {
  const target = messages.value.find(x => x.id === Number(m.id));
  if (target) { target.recalled = true; target.content = '消息已撤回'; }
}

async function scrollBottom() {
  await nextTick();
  if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight;
}

async function load() {
  loading.value = true;
  try {
    const data = await api.get('/trade/' + convoId);
    convo.value = data;
    messages.value = data.messages.map(normalize);
    newPrice.value = data.price;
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
  socket.emit('trade:join', { conversationId: convoId });
  socket.on('trade:new', m => {
    if (Number(m.conversation_id) !== convoId) return;
    if (messages.value.some(x => x.id === Number(m.id) && Number(m.id) !== 0)) return;
    messages.value.push(normalize(m));
    scrollBottom();
  });
  socket.on('trade:update', onUpdate);
}

function send() {
  if (!text.value) return;
  if (!socket) socket = connectSocket();
  socket.emit('trade:send', { conversationId: convoId, content: text.value }, res => {
    if (res && res.error) ui.toast(res.error);
    else text.value = '';
  });
}

async function changePrice() {
  try {
    await api.post('/trade/' + convoId + '/price', { price: newPrice.value });
    showPrice.value = false;
    ui.toast('价格已修改');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(async () => {
  await load();
  bindSocket();
});

onUnmounted(() => {
  if (socket) {
    socket.emit('trade:leave', { conversationId: convoId });
    socket.off('trade:new');
    socket.off('trade:update', onUpdate);
  }
});
</script>
