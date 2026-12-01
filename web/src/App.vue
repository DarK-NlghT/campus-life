<template>
  <div v-if="isLogin"><router-view /></div>
  <div v-else>
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand"><span class="brand-mark">校</span><span>校园生活助手</span></div>
        <nav class="nav">
          <router-link v-for="n in navs" :key="n.to" :to="n.to" :class="{ active: isActive(n) }">
            {{ n.label }}
            <span v-if="n.to === '/messages' && badgeCount > 0" class="badge">{{ badgeCount > 99 ? '99+' : badgeCount }}</span>
          </router-link>
        </nav>
        <div class="me-chip">
          <span class="avatar sm">{{ (auth.user?.name || '?').charAt(0) }}</span>
          <span>{{ auth.user?.name }}</span>
          <button class="btn btn-ghost btn-sm" @click="logout">退出</button>
        </div>
      </div>
    </header>
    <router-view :key="$route.fullPath" />
    <div class="toast" :class="{ show: ui.visible }">{{ ui.text }}</div>
  </div>
</template>

<script setup>
import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from './stores/auth';
import { useUi } from './stores/ui';
import { useChat } from './stores/chat';
import { useUserCache } from './stores/userCache';
import { connectSocket, disconnectSocket, getSocket } from './socket';

const auth = useAuth();
const ui = useUi();
const chat = useChat();
const userCache = useUserCache();
const route = useRoute();
const router = useRouter();

const isLogin = computed(() => route.meta.plain);
const unread = computed(() => auth.stats.unread || 0);
const badgeCount = computed(() => unread.value + chat.total);

const navs = computed(() => {
  const list = [
    { to: '/home', label: '首页', match: ['/home'] },
    { to: '/plaza', label: '搭子', match: ['/plaza', '/invite', '/publish', '/group-recs'] },
    { to: '/market', label: '二手', match: ['/market', '/product', '/sell'] },
    { to: '/messages', label: '消息', match: ['/messages', '/chat', '/group', '/trade'] },
    { to: '/my', label: '我的', match: ['/my', '/reviews', '/profile'] }
  ];
  if (auth.user?.role === 'admin') list.push({ to: '/admin/dashboard', label: '管理后台', match: ['/admin'] });
  return list;
});

function isActive(n) {
  return n.match.some(m => route.path === m || route.path.startsWith(m + '/'));
}

function logout() {
  disconnectSocket();
  auth.logout();
  router.push('/login');
}

function bindSocket() {
  const s = connectSocket();
  if (!s) return;
  // 连接/重连成功后刷新一次用户信息（覆盖服务重启、后台改状态等场景）
  s.off('connect');
  s.on('connect', () => { auth.fetchMe().catch(() => {}); });
  s.off('notification:new');
  s.on('notification:new', async n => {
    ui.toast(n.title);
    try { await auth.fetchMe(); } catch { /* ignore */ }
  });
  // 任意用户资料（头像/昵称/状态）变更 → 写入全局缓存，所有头像组件实时刷新
  s.off('user:update');
  s.on('user:update', data => {
    if (!data || data.id == null) return;
    userCache.set(data.id, { name: data.name, avatar: data.avatar });
    // 自己的资料/状态变更：同步本地 auth.user（顶栏 / 我的页立即更新，如申诉通过解封）
    if (auth.user && Number(data.id) === Number(auth.user.id)) {
      if (data.name != null) auth.user.name = data.name;
      if (data.avatar !== undefined) auth.user.avatar = data.avatar;
      if (data.status != null) auth.user.status = data.status;
      if (data.banUntil !== undefined) auth.user.banUntil = data.banUntil;
      if (data.banReason !== undefined) auth.user.banReason = data.banReason;
      if (data.banEvidence !== undefined) auth.user.banEvidence = data.banEvidence;
    }
  });
  // 私聊 / 群聊 / 二手沟通 新消息提醒
  s.off('message:new');
  s.on('message:new', data => {
    if (!data) return;
    const onThisChat =
      (data.kind === 'private' && route.path === '/pchat/' + data.chatId) ||
      (data.kind === 'buddy' && route.path === '/bchat/' + data.chatId) ||
      (data.kind === 'group' && route.path === '/chat/' + data.groupId) ||
      (data.kind === 'trade' && route.path === '/trade/' + data.conversationId);
    if (onThisChat) return;
    const id = (data.kind === 'private' || data.kind === 'buddy') ? data.chatId
      : data.kind === 'group' ? data.groupId
      : data.conversationId;
    chat.increase({ kind: data.kind, id });
    const short = String(data.content || '').slice(0, 24);
    if (data.kind === 'group') ui.toast(`群聊「${data.groupName}」${data.fromName}：${short}`);
    else if (data.kind === 'trade') ui.toast(`${data.fromName} 在二手沟通中发来消息：${short}`);
    else if (data.kind === 'buddy') ui.toast(`${data.fromName} 在历史搭子中发来消息：${short}`);
    else ui.toast(`${data.fromName} 私聊你：${short}`);
  });
}

onMounted(() => {
  if (auth.token) bindSocket();
});

// 进入具体会话时，清除该会话的未读
watch(() => route.path, p => {
  let m;
  if ((m = p.match(/^\/pchat\/(\d+)/))) chat.clear('private:' + m[1]);
  else if ((m = p.match(/^\/bchat\/(\d+)/))) chat.clear('buddy:' + m[1]);
  else if ((m = p.match(/^\/chat\/(\d+)/))) chat.clear('group:' + m[1]);
  else if ((m = p.match(/^\/trade\/(\d+)/))) chat.clear('trade:' + m[1]);
}, { immediate: true });

watch(() => auth.token, token => {
  if (token) bindSocket();
});
</script>
