<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">搭子广场</div>
      <div class="ps">按标签筛选，逐条查看邀约，确认后发起匹配申请</div>
    </div>

    <div class="filters">
      <span v-for="t in allTags" :key="t" class="chip" :class="{ on: selected.includes(t) }" @click="toggleTag(t)">{{ t }}</span>
      <select v-model="sort" @change="load" style="padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:12.5px;color:var(--gray)">
        <option value="match">匹配度优先</option>
        <option value="time">时间最近优先</option>
      </select>
      <span class="spacer"></span>
      <span class="index-badge">共 {{ list.length }} 条</span>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">暂无符合标签的邀约，换个标签试试</div></div>
    <template v-else>
      <div class="single">
        <div class="row between" style="align-items:flex-start">
          <span class="status" :class="statusCls(cur.status)">{{ cur.status }}</span>
          <div class="score" style="font-size:26px">{{ cur.match }}<small>% 匹配</small></div>
        </div>
        <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
        <div class="item-sub">{{ cur.type }} · 需要 {{ cur.count }} 人 · {{ cur.ownerName }}</div>
        <div class="item-tags" v-if="cur.oneToOne"><span class="tag">一对一搭子 · 不建群</span></div>
        <div class="divider"></div>
        <div class="kv"><span class="k">活动时间</span><span class="v">{{ cur.time }}</span></div>
        <div class="kv"><span class="k">集合地点</span><span class="v">{{ cur.place }}</span></div>
        <div class="kv"><span class="k">已确认人数</span><span class="v">{{ cur.approvedCount + 1 }} / {{ cur.count }}</span></div>
        <div class="kv"><span class="k">备注</span><span class="v" style="max-width:65%">{{ cur.note || '暂无备注' }}</span></div>
        <div class="item-tags">
          <span v-for="t in cur.tags" :key="t" class="tag">{{ t }}</span>
        </div>
        <div class="row between" style="margin-top:20px">
          <button class="btn btn-outline btn-sm" @click="$router.push('/invite/' + cur.id)">查看详情</button>
          <button v-if="cur.ownerId === auth.user?.id" class="btn btn-outline btn-sm" disabled>我发起的邀约</button>
          <button v-else-if="cur.relation === 'joined'" class="btn btn-outline btn-sm" disabled>{{ cur.appliedStatus || '已申请' }}</button>
          <button v-else-if="cur.oneToOne" class="btn btn-primary btn-sm" @click="accept(cur)">接受邀约</button>
          <button v-else class="btn btn-primary btn-sm" @click="apply(cur)">发起匹配</button>
        </div>
      </div>
      <Pager v-model="idx" :total="list.length" label="条邀约" />
    </template>

    <div class="row between" style="margin-top:18px">
      <button class="btn btn-primary" @click="$router.push('/publish')">发布邀约</button>
      <button class="btn btn-outline" @click="$router.push('/group-recs')">热门群聊</button>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import Pager from '../components/Pager.vue';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';
import { useAuth } from '../stores/auth';

const ui = useUi();
const auth = useAuth();
const router = useRouter();
const tagsBase = ['干饭', '自习', '跑步', '球类', '早睡', '社牛', '认人'];
const allTags = ref(tagsBase);
const selected = ref([]);
const sort = ref('match');
const list = ref([]);
const idx = ref(0);
const loading = ref(true);

const cur = computed(() => list.value[idx.value] || {});

async function load() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (selected.value.length) params.set('tags', selected.value.join(','));
    params.set('sort', sort.value);
    list.value = await api.get('/invites?' + params.toString());
    idx.value = 0;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function toggleTag(t) {
  const i = selected.value.indexOf(t);
  if (i >= 0) selected.value.splice(i, 1);
  else selected.value.push(t);
  load();
}

async function apply(item) {
  try {
    await api.post('/invites/' + item.id + '/apply');
    ui.toast('申请已发出，等待发起人确认');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function accept(item) {
  if (!confirm('接受这条一对一邀约？接受后会直接和对方建立私聊。')) return;
  try {
    const r = await api.post('/invites/' + item.id + '/accept');
    ui.toast('已接受邀约，开始和对方沟通吧');
    router.push('/pchat/' + r.chatId);
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
watch(sort, load);
</script>
