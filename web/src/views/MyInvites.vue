<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">我的邀约</div>
      <div class="ps">我发起与我参与的邀约，逐条查看状态</div>
    </div>
    <div class="seg">
      <button :class="{ on: tab === 'mine' }" @click="switchTab('mine')">我发起的</button>
      <button :class="{ on: tab === 'joined' }" @click="switchTab('joined')">我参与的</button>
    </div>

    <div style="margin-top:16px">
      <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
      <div v-else-if="!list.length" class="single"><div class="empty">这里还没有邀约</div></div>
      <template v-else>
        <div class="single">
          <div class="row between" style="align-items:flex-start">
            <span class="status" :class="statusCls(cur.status)">{{ cur.status }}</span>
            <span class="tiny">{{ cur.time }}</span>
          </div>
          <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
          <div class="item-sub">{{ cur.type }} · {{ cur.place }} · 需要 {{ cur.count }} 人</div>
          <div class="item-tags"><span v-for="t in cur.tags" :key="t" class="tag">{{ t }}</span></div>
          <div class="notice" style="margin-top:16px">{{ cur.note || '暂无备注' }}</div>
          <div class="row" style="margin-top:18px;justify-content:flex-end;gap:8px;flex-wrap:wrap">
            <button class="btn btn-outline btn-sm" @click="$router.push('/invite/' + cur.id)">查看详情</button>
            <button v-if="cur.privateChatId" class="btn btn-ghost btn-sm" @click="$router.push('/pchat/' + cur.privateChatId)">一对一私聊</button>
            <button v-if="cur.groupId && (cur.appliedStatus === '已通过' || cur.status === '已匹配' || cur.status === '已完成')" class="btn btn-ghost btn-sm" @click="$router.push('/chat/' + cur.groupId)">进入群聊</button>
            <!-- 发起人完成邀约按钮 -->
            <template v-if="tab === 'mine' && cur.status === '已匹配'">
              <button class="btn btn-primary btn-sm" @click="completeInvite(cur)">✓ 标记完成</button>
            </template>
            <template v-if="tab === 'mine' && cur.status === '招募中'">
              <button class="btn btn-danger btn-sm" @click="cancel(cur)">取消邀约</button>
            </template>
            <template v-else-if="tab === 'mine' && cur.status !== '已取消' && cur.status !== '已完成'">
              <button class="btn btn-danger btn-sm" @click="cancel(cur)">取消邀约</button>
            </template>
          </div>
        </div>
        <Pager v-model="idx" :total="list.length" label="条邀约" />
      </template>
    </div>

    <div class="row between" style="margin-top:18px">
      <button class="btn btn-primary" @click="$router.push('/publish')">发布新邀约</button>
      <div class="row" style="gap:8px">
        <button class="btn btn-outline" @click="$router.push('/calendar')">邀约日历</button>
        <button class="btn btn-outline" @click="$router.push('/plaza')">去搭子广场</button>
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import Pager from '../components/Pager.vue';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';

const ui = useUi();
const tab = ref('mine');
const list = ref([]);
const idx = ref(0);
const loading = ref(true);
const cur = computed(() => list.value[idx.value] || { tags: [] });

async function load() {
  loading.value = true;
  try {
    list.value = await api.get('/invites/mine?type=' + tab.value);
    idx.value = 0;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function switchTab(t) {
  tab.value = t;
  load();
}

function cancel(item) {
  if (!confirm('取消这条邀约？取消后活动群聊会归档。')) return;
  api.post('/invites/' + item.id + '/cancel')
    .then(() => { ui.toast('邀约已取消'); load(); })
    .catch(e => ui.toast(e.message));
}

function completeInvite(item) {
  if (!confirm('确认标记本次邀约为完成？完成后会通知参与的同学可以互评。')) return;
  api.post('/invites/' + item.id + '/complete')
    .then(() => { ui.toast('已标记完成，感谢大家！'); load(); })
    .catch(e => ui.toast(e.message));
}

onMounted(load);
</script>
