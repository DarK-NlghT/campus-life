<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/messages')">← 返回消息</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <div v-else-if="!chat" class="single"><div class="empty">会话不存在或对方尚未同意联系</div></div>
    <template v-else>
      <div class="page-head" style="margin-top:6px">
        <div class="pt">历史搭子</div>
        <div class="ps">与 {{ chat.peer.name }} · 对方已同意联系 · 长期有效</div>
      </div>
      <div class="single tight">
        <div class="chat">
          <div class="chat-head">
            <UserAvatar :user-id="chat.peer.id" :name="chat.peer.name" :avatar="chat.peer.avatar" />
            <div style="flex:1">
              <div style="font-weight:600">{{ chat.peer.name }}</div>
              <div class="tiny">{{ chat.peer.college }} · 历史搭子 · 消息实时同步</div>
            </div>
            <button class="btn btn-ghost btn-sm" @click="openReview">评价 TA</button>
          </div>
          <div class="chat-body" ref="bodyEl">
            <div v-for="m in messages" :key="m.id" class="bubble" :class="m.mine ? 'me' : 'them'" @contextmenu.prevent="tryRecall(m)">
              <div class="tiny" v-if="!m.mine" style="opacity:.75;margin-bottom:2px">{{ m.userName }}</div>
              <div :style="m.recalled ? 'color:#9AAFC4;font-style:italic' : ''">{{ m.recalled ? '消息已撤回' : m.content }}</div>
              <div class="t">{{ m.createdAt }}</div>
              <div v-if="m.mine && !m.recalled && canRecall(m)" class="tool" @click.stop="tryRecall(m)">撤回</div>
            </div>
            <div v-if="!messages.length" class="empty">你们已经是历史搭子，打个招呼吧</div>
          </div>
          <div class="composer">
            <input v-model.trim="text" placeholder="输入消息…" @keydown.enter.prevent="send">
            <button class="btn btn-primary" @click="send">发送</button>
          </div>
        </div>
      </div>
    </template>

    <!-- 匿名评价弹窗 -->
    <div v-if="reviewOpen" class="modal-mask" @click.self="reviewOpen = false">
      <div class="modal">
        <h3>匿名评价 · {{ chat.peer.name }}</h3>
        <p class="mp">评价完全匿名：对方不会收到任何提示，也看不到是谁评价的。</p>
        <div class="star-row" v-for="s in starDefs" :key="s.key">
          <span class="sl">{{ s.label }}</span>
          <div class="stars">
            <span
              v-for="i in 5"
              :key="i"
              :style="{ color: i <= form[s.key] ? '#B26A00' : '#DCE3EC' }"
              @click="form[s.key] = (form[s.key] === i ? i - 1 : i)"
            >★</span>
          </div>
          <span class="tiny muted">{{ form[s.key] }} 星</span>
        </div>
        <div class="field" style="margin-top:10px">
          <label>评价内容（仅自己可见）</label>
          <textarea v-model.trim="form.note" placeholder="记录这次相处的感受（选填）"></textarea>
        </div>
        <div class="form-error" v-if="reviewError">{{ reviewError }}</div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="reviewOpen = false">取消</button>
          <button class="btn btn-primary" :disabled="reviewSaving" @click="saveReview">
            {{ reviewSaving ? '提交中…' : (reviewed ? '保存并修改' : '匿名提交') }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import api from '../api';
import { connectSocket } from '../socket';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';
import UserAvatar from '../components/UserAvatar.vue';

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

const reviewOpen = ref(false);
const reviewed = ref(false);
const reviewSaving = ref(false);
const reviewError = ref('');
const form = reactive({ punctual: 0, feeling: 0, promise: 0, note: '' });
const starDefs = [
  { key: 'punctual', label: '守时' },
  { key: 'feeling', label: '相处体验' },
  { key: 'promise', label: '履约完成' }
];

function normalize(m) {
  const full = String(m.createdAt || m.created_at || '');
  return {
    id: Number(m.id),
    userId: Number(m.userId ?? m.user_id),
    userName: m.userName || m.user_name,
    content: m.content,
    recalled: !!m.recalled,
    mine: m.mine !== undefined ? !!m.mine : Number(m.user_id) === auth.user.id,
    createdAt: full.replace('T', ' ').slice(0, 16),
    ts: full
  };
}

// 仅自己发出、未撤回、且 2 分钟内的消息可撤回
function canRecall(m) {
  const t = new Date((m.ts || '').replace(' ', 'T')).getTime();
  return !!t && (Date.now() - t) < 120000;
}

function tryRecall(m) {
  if (!m.mine || m.recalled) return;
  if (!canRecall(m)) { ui.toast('发出超过 2 分钟的消息无法撤回'); return; }
  if (!confirm('撤回这条消息？')) return;
  if (!socket) socket = connectSocket();
  socket.emit('buddy:recall', { chatId, messageId: m.id }, res => {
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
    const data = await api.get('/buddies/chats/' + chatId);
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
  socket.emit('buddy:join', { chatId });
  socket.on('buddy:new', m => {
    if (Number(m.chat_id) !== chatId) return;
    if (messages.value.some(x => x.id === Number(m.id))) return;
    messages.value.push(normalize(m));
    scrollBottom();
  });
  socket.on('buddy:update', onUpdate);
}

function send() {
  if (!text.value) return;
  if (!socket) socket = connectSocket();
  socket.emit('buddy:send', { chatId, content: text.value }, res => {
    if (res && res.error) ui.toast(res.error);
    else text.value = '';
  });
}

async function openReview() {
  reviewError.value = '';
  try {
    const r = await api.get('/reviews/buddy/' + chat.value.peer.id);
    reviewed.value = !!r.reviewed;
    if (r.reviewed) {
      form.punctual = r.review.punctual;
      form.feeling = r.review.feeling;
      form.promise = r.review.promise;
      form.note = r.review.note || '';
    } else {
      form.punctual = 5; form.feeling = 5; form.promise = 5; form.note = '';
    }
    reviewOpen.value = true;
  } catch (e) {
    ui.toast(e.message);
  }
}

async function saveReview() {
  reviewError.value = '';
  if (!form.punctual && !form.feeling && !form.promise) {
    reviewError.value = '请至少给一项评分';
    return;
  }
  reviewSaving.value = true;
  try {
    await api.post('/reviews/buddy', {
      revieweeId: chat.value.peer.id,
      punctual: form.punctual,
      feeling: form.feeling,
      promise: form.promise,
      note: form.note
    });
    reviewed.value = true;
    reviewOpen.value = false;
    ui.toast('已匿名保存评价');
  } catch (e) {
    reviewError.value = e.message;
  } finally {
    reviewSaving.value = false;
  }
}

onMounted(async () => {
  await load();
  bindSocket();
});

onUnmounted(() => {
  if (socket) {
    socket.emit('buddy:leave', { chatId });
    socket.off('buddy:new');
    socket.off('buddy:update', onUpdate);
  }
});
</script>
