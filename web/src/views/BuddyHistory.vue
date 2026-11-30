<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">我的历史搭子</div>
      <div class="ps">一起参与过已匹配/已完成邀约的同学</div>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">还没有匹配过搭子，去广场逛逛吧</div></div>

    <div v-else class="single">
      <div v-for="(b, i) in list" :key="i" class="buddy-card">
        <div class="row" style="gap:14px">
          <div class="avatar lg" v-if="!b.avatar" :style="{ background: 'linear-gradient(135deg,#2F91DA,#0067C5)' }">{{ (b.name || '?').charAt(0) }}</div>
          <img v-else class="avatar lg" :src="b.avatar" style="object-fit:cover">
          <div style="flex:1">
            <div style="font-size:16px;font-weight:700">{{ b.name }}</div>
            <div class="muted" style="font-size:12.5px">{{ b.college }} · {{ b.account }}</div>
            <div class="tiny" style="margin-top:4px">{{ b.type }}：{{ b.inviteTitle || b.group_name }} {{ b.startTime || b.invite_time ? '· ' + (b.startTime || b.invite_time).slice(0, 16) : '' }}</div>
          </div>
          <button class="btn btn-outline btn-sm" @click="chatWith(b)">联系</button>
        </div>
        <div class="divider"></div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useUi } from '../stores/ui';
import { useAuth } from '../stores/auth';

const ui = useUi();
const auth = useAuth();
const router = useRouter();
const loading = ref(true);
const list = ref([]);

async function load() {
  loading.value = true;
  try {
    list.value = await api.get('/auth/buddies/history');
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

async function chatWith(b) {
  try {
    // 查看是否已有一对一私聊
    const pcs = await api.get('/private/list');
    const me = auth.user?.id;
    const exist = pcs.find(c => {
      // private list 里 peerName 对不上 id，我们用 invite title 判断比较困难
      // 简化：直接搜索 private 列表，找到 peer 名相同的
      return c.peerName === b.name;
    });
    if (exist) {
      router.push('/pchat/' + exist.id);
      return;
    }
    // 如果找不到已有的一对一，只能提示用户
    ui.toast('暂时无法直接发起聊天，请去邀约中联系');
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
</script>
