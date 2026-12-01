<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">消息</div>
      <div class="ps">群聊、买卖沟通与系统提醒分开查看</div>
    </div>
    <div class="seg">
      <button :class="{ on: tab === 'group' }" @click="switchTab('group')">
        搭子匹配 <span v-if="chat.buddyTotal" class="badge">{{ chat.buddyTotal }}</span>
      </button>
      <button :class="{ on: tab === 'trade' }" @click="switchTab('trade')">
        二手沟通 <span v-if="chat.tradeCount" class="badge">{{ chat.tradeCount }}</span>
      </button>
      <button :class="{ on: tab === 'history' }" @click="switchTab('history')">
        历史搭子 <span v-if="buddyCount" class="badge">{{ buddyCount }}</span>
      </button>
      <button :class="{ on: tab === 'remind' }" @click="switchTab('remind')">消息提醒</button>
    </div>

    <div style="margin-top:16px">
      <template v-if="tab === 'group'">
        <!-- 一对一搭子 -->
        <div class="h3" style="margin-bottom:10px">一对一</div>
        <div v-if="!privates.length" class="single empty-box"><div class="empty">暂无一对一私聊</div></div>
        <div v-for="c in privates" :key="'p' + c.id" class="single chat-item" :class="{ unread: chat.count('private:' + c.id) }" @click="$router.push('/pchat/' + c.id)">
          <div class="row between">
            <div class="row" style="gap:12px;min-width:0">
              <span class="avatar lg" :style="{ background: 'linear-gradient(135deg,#2F91DA,#0067C5)' }">{{ c.peerName.charAt(0) }}</span>
              <div style="min-width:0">
                <div style="font-size:16px;font-weight:700">{{ c.peerName }}</div>
                <div class="tiny">{{ c.title }} · {{ c.place }}</div>
                <div class="tiny ellipsis">{{ c.lastMessage ? c.lastMessage.user + '：' + c.lastMessage.content : '已接受邀约，可以开始沟通了' }}</div>
              </div>
            </div>
            <span v-if="chat.count('private:' + c.id)" class="badge">{{ chat.count('private:' + c.id) }}</span>
            <span v-else-if="['已完成','已取消'].includes(c.inviteStatus)" class="tag">查看历史消息</span>
            <span v-else class="tag">一对一</span>
          </div>
        </div>

        <!-- 搭子群聊 -->
        <div class="h3" style="margin:22px 0 10px">搭子群聊</div>
        <div v-if="!groups.length" class="single empty-box"><div class="empty">还没有加入任何群聊</div></div>
        <div v-for="g in groups" :key="g.id" class="single chat-item" :class="{ unread: chat.count('group:' + g.id) }" @click="$router.push('/chat/' + g.id)">
          <div class="row between">
            <div class="row" style="gap:12px;min-width:0">
              <span class="avatar lg" :style="{ background: 'linear-gradient(135deg,#9A6100,#002E6E)' }">{{ g.name.charAt(0) }}</span>
              <div style="min-width:0">
                <div style="font-size:16px;font-weight:700">{{ g.name }}</div>
                <div class="tiny">{{ g.memberCount }} / {{ g.capacity }} 人 · {{ g.isOpen ? '对外开放' : '已关闭对外' }}</div>
                <div class="tiny ellipsis">{{ g.lastMessage ? g.lastMessage.user + '：' + g.lastMessage.content : '暂无消息' }}</div>
              </div>
            </div>
            <div class="row" style="gap:8px">
              <span v-if="chat.count('group:' + g.id)" class="badge">{{ chat.count('group:' + g.id) }}</span>
              <span v-if="g.pendingCount" class="badge">{{ g.pendingCount }}</span>
              <button class="btn btn-outline btn-sm" @click.stop="$router.push('/group/' + g.id)">群资料</button>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'trade'">
        <div v-if="!trades.length" class="single empty-box"><div class="empty">暂无买卖沟通</div></div>
        <div v-for="c in trades" :key="c.id" class="single chat-item" :class="{ unread: chat.count('trade:' + c.id) }" @click="$router.push('/trade/' + c.id)">
          <div class="row between">
            <div>
              <div style="font-size:16px;font-weight:700">{{ c.title }}</div>
              <div class="tiny">{{ c.role === 'buyer' ? '卖家' : '买家' }}：{{ c.peerName }} · ¥{{ c.price.toFixed(2) }}</div>
              <div class="tiny ellipsis">{{ c.lastMessage ? c.lastMessage.user + '：' + c.lastMessage.content : '暂无消息' }}</div>
            </div>
            <div class="row" style="gap:8px">
              <span v-if="chat.count('trade:' + c.id)" class="badge">{{ chat.count('trade:' + c.id) }}</span>
              <span class="status" :class="c.productStatus === '在售' ? 'done' : 'cancel'">{{ c.productStatus }}</span>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'history'">
        <div class="h3" style="margin-bottom:10px">待处理联系请求</div>
        <div v-if="!pendingIncoming.length" class="single empty-box"><div class="empty">暂无待处理的联系请求</div></div>
        <div v-for="r in pendingIncoming" :key="'r' + r.id" class="single chat-item">
          <div class="row between">
            <div class="row" style="gap:12px;min-width:0">
              <img v-if="r.avatar" class="avatar lg" :src="r.avatar" style="object-fit:cover">
              <span v-else class="avatar lg" :style="{ background: 'linear-gradient(135deg,#2F91DA,#0067C5)' }">{{ r.name.charAt(0) }}</span>
              <div style="min-width:0">
                <div style="font-size:16px;font-weight:700">{{ r.name }}</div>
                <div class="tiny">{{ r.college }} · {{ r.account }}</div>
                <div class="tiny">请求在历史搭子中与你联系</div>
              </div>
            </div>
            <div class="row" style="gap:8px">
              <button class="btn btn-primary btn-sm" @click="decide(r.id, 'approve')">同意</button>
              <button class="btn btn-outline btn-sm" @click="decide(r.id, 'reject')">拒绝</button>
            </div>
          </div>
        </div>

        <div class="h3" style="margin:22px 0 10px">已同意的历史搭子</div>
        <div v-if="!buddyChats.length" class="single empty-box"><div class="empty">还没有已同意的历史搭子</div></div>
        <div v-for="c in buddyChats" :key="'b' + c.id" class="single chat-item" :class="{ unread: chat.count('buddy:' + c.id) }" @click="$router.push('/bchat/' + c.id)">
          <div class="row between">
            <div class="row" style="gap:12px;min-width:0">
              <img v-if="c.peer.avatar" class="avatar lg" :src="c.peer.avatar" style="object-fit:cover">
              <span v-else class="avatar lg" :style="{ background: 'linear-gradient(135deg,#9A6100,#002E6E)' }">{{ c.peer.name.charAt(0) }}</span>
              <div style="min-width:0">
                <div style="font-size:16px;font-weight:700">{{ c.peer.name }}</div>
                <div class="tiny">{{ c.peer.college }}</div>
                <div class="tiny ellipsis">{{ c.lastMessage ? c.lastMessage.user + '：' + c.lastMessage.content : '已同意联系，可以开始聊天了' }}</div>
              </div>
            </div>
            <span v-if="chat.count('buddy:' + c.id)" class="badge">{{ chat.count('buddy:' + c.id) }}</span>
            <span v-else class="tag">历史搭子</span>
          </div>
        </div>

        <template v-if="pendingOutgoing.length">
          <div class="h3" style="margin:22px 0 10px">等待对方同意</div>
          <div v-for="r in pendingOutgoing" :key="'o' + r.id" class="single chat-item">
            <div class="row between">
              <div>
                <div style="font-size:15px;font-weight:600">{{ r.name }}</div>
                <div class="tiny">{{ r.college }}</div>
              </div>
              <span class="status cancel">等待同意</span>
            </div>
          </div>
        </template>
      </template>

      <template v-else>
        <div class="row between" style="margin-bottom:12px">
          <span class="tiny">共 {{ notifications.length }} 条提醒</span>
          <button class="link" @click="readAll">全部标为已读</button>
        </div>
        <div v-if="!notifications.length" class="single empty-box"><div class="empty">暂无消息提醒</div></div>
        <div v-for="n in notifications" :key="n.id" class="single notice-item" @click="openNotice(n)">
          <div class="row between">
            <div class="row" style="gap:8px">
              <span class="tag">{{ n.category }}</span>
              <span v-if="!n.is_read" class="badge">新</span>
            </div>
            <span class="tiny">{{ n.created_at }}</span>
          </div>
          <div style="font-size:14.5px;font-weight:600;margin-top:8px">{{ n.title }}</div>
          <div class="tiny" style="margin-top:4px">{{ n.content }}</div>
        </div>
      </template>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';
import { useChat } from '../stores/chat';

const auth = useAuth();
const ui = useUi();
const chat = useChat();
const router = useRouter();
const tab = ref('group');
const groups = ref([]);
const privates = ref([]);
const trades = ref([]);
const notifications = ref([]);
const buddyChats = ref([]);
const incomingReqs = ref([]);
const outgoingReqs = ref([]);

const pendingIncoming = computed(() => incomingReqs.value.filter(r => r.status === '待同意'));
const pendingOutgoing = computed(() => outgoingReqs.value.filter(r => r.status === '待同意'));
const buddyCount = computed(() => chat.buddyChatCount);

async function load() {
  try {
    if (tab.value === 'group') {
      const [g, p] = await Promise.all([api.get('/groups/mine/list'), api.get('/private/list')]);
      groups.value = g;
      privates.value = p;
    } else if (tab.value === 'trade') trades.value = await api.get('/trade/list');
    else if (tab.value === 'history') {
      const [chats, reqs] = await Promise.all([api.get('/buddies/chats'), api.get('/buddies/requests')]);
      buddyChats.value = chats;
      incomingReqs.value = reqs.incoming || [];
      outgoingReqs.value = reqs.outgoing || [];
    } else notifications.value = await api.get('/notifications');
  } catch (e) {
    ui.toast(e.message);
  }
}

async function decide(id, action) {
  try {
    const r = await api.post('/buddies/requests/' + id + '/decision', { action });
    ui.toast(action === 'approve' ? '已同意，可开始聊天' : '已拒绝该请求');
    await load();
    if (action === 'approve' && r.chatId) router.push('/bchat/' + r.chatId);
  } catch (e) {
    ui.toast(e.message);
  }
}

async function openNotice(n) {
  try {
    if (!n.is_read) {
      await api.post('/notifications/' + n.id + '/read');
      await auth.fetchMe();
    }
    if (n.link) router.push(n.link.replace('#', ''));
  } catch (e) {
    ui.toast(e.message);
  }
}

async function readAll() {
  try {
    await api.post('/notifications/read-all');
    await Promise.all([load(), auth.fetchMe()]);
  } catch (e) {
    ui.toast(e.message);
  }
}

function switchTab(t) {
  tab.value = t;
}

onMounted(load);
watch(tab, load);
</script>
