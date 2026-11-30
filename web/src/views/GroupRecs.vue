<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/plaza')">← 返回搭子广场</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">热门搭子群聊</div>
      <div class="ps">加入需要提交申请，群内成员同意后才能进群；已关闭对外的群不会出现在这里</div>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">暂无推荐群聊</div></div>
    <template v-else>
      <div class="single">
        <div class="row between">
          <span class="tag">{{ cur.type }}</span>
          <span class="tiny">{{ cur.memberCount }} / {{ cur.capacity }} 人 · {{ cur.full ? '已满员' : '还差 ' + (cur.capacity - cur.memberCount) + ' 人' }}</span>
        </div>
        <div class="item-title" style="margin-top:12px">{{ cur.name }}</div>
        <div class="item-sub">{{ cur.desc }}</div>
        <div class="bar" style="margin-top:16px"><i :style="{ width: Math.min(100, Math.round(cur.memberCount / cur.capacity * 100)) + '%' }"></i></div>
        <div class="kv" style="margin-top:16px"><span class="k">活动安排</span><span class="v">{{ cur.activity }}</span></div>
        <div class="kv"><span class="k">群主</span><span class="v">{{ cur.ownerName }}</span></div>

        <div class="notice" style="margin-top:16px">
          为防止广告和陌生人乱进，加入采用<strong>申请制</strong>：提交后由群成员审批，通过后自动进群并收到通知。
        </div>

        <div class="row" style="margin-top:18px;justify-content:flex-end;gap:10px">
          <template v-if="cur.requestStatus === '待审批'">
            <button class="btn btn-outline btn-sm" disabled>申请审批中</button>
          </template>
          <template v-else-if="cur.requestStatus === '已通过'">
            <button class="btn btn-primary btn-sm" @click="$router.push('/messages')">已加入 · 去聊天</button>
          </template>
          <template v-else>
            <button class="btn btn-primary btn-sm" :disabled="cur.full" @click="requestJoin">{{ cur.full ? '已满员' : cur.requestStatus === '已拒绝' ? '重新申请加入' : '申请加入' }}</button>
          </template>
        </div>
      </div>
      <Pager v-model="idx" :total="list.length" label="个群聊" />
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import Pager from '../components/Pager.vue';
import { useUi } from '../stores/ui';

const ui = useUi();
const list = ref([]);
const idx = ref(0);
const loading = ref(true);
const cur = computed(() => list.value[idx.value] || {});

async function load() {
  loading.value = true;
  try {
    list.value = await api.get('/groups/recs/list');
    if (idx.value >= list.value.length) idx.value = 0;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

async function requestJoin() {
  try {
    await api.post('/groups/' + cur.value.id + '/join-request');
    ui.toast('申请已提交，等待群成员审批');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
</script>
