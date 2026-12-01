<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">搭子广场</div>
      <div class="ps">勾选标签筛选结伴邀约，按匹配度或时间排序浏览</div>
    </div>

    <div class="filters">
      <span v-for="t in allTags" :key="t" class="chip" :class="{ on: selected.includes(t) }" @click="toggleTag(t)">{{ t }}</span>
      <select v-model="sort" @change="load" style="padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:12.5px;color:var(--gray)">
        <option value="match">匹配度从高到低</option>
        <option value="time">时间最近优先</option>
      </select>
      <span class="spacer"></span>
      <span class="index-badge">共 {{ list.length }} 条</span>
      <button class="btn btn-primary btn-sm" @click="$router.push('/publish')">发布邀约</button>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">暂无符合条件的邀约，试试清空标签筛选</div></div>

    <div v-else class="grid2">
      <div v-for="inv in list" :key="inv.id" class="single card-item" @click="goDetail(inv)">
        <div class="row between" style="align-items:flex-start">
          <span class="status" :class="statusCls(inv.status)">{{ inv.status }}</span>
          <div class="match-badge">{{ inv.match }}<small>% 匹配</small></div>
        </div>
        <div class="card-title">{{ inv.title }}</div>
        <div class="card-sub">{{ inv.type }} · {{ inv.time }}</div>
        <div class="card-sub muted">地点：{{ inv.place }} · 还差 {{ inv.count - (inv.approvedCount + 1) }} 人</div>
        <div class="item-tags">
          <span v-for="t in inv.tags.slice(0, 3)" :key="t" class="tag">{{ t }}</span>
          <span v-if="inv.oneToOne" class="tag tag-blue">一对一</span>
          <span v-else class="tag" style="background:#E8F7EE;color:#1E9E5A">多人·{{ inv.count }}人</span>
        </div>
        <div class="row between" style="margin-top:12px">
          <span class="tiny muted">发起人：{{ inv.ownerName }}</span>
          <button class="btn btn-primary btn-sm" @click.stop="action(inv)">
            {{ inv.ownerId === auth.user?.id ? '查看详情' : inv.oneToOne ? '接受邀约' : '发起匹配' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 热门群聊推荐区域 -->
    <div class="page-head" style="margin-top:30px">
      <div class="pt">热门群聊推荐</div>
      <div class="ps">加入需要申请，群成员同意后才能进群</div>
    </div>

    <div class="filters">
      <span class="spacer"></span>
      <button class="btn btn-outline btn-sm" @click="$router.push('/group-recs')">全部群聊 ›</button>
    </div>

    <div v-if="recLoading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!recs.length" class="single"><div class="empty">暂无推荐群聊</div></div>

    <div v-else class="grid2">
      <div v-for="g in recs" :key="g.id" class="single card-item" @click="$router.push('/group/' + g.id)">
        <div class="row between" style="align-items:flex-start">
          <span class="card-title" style="margin-top:0">{{ g.name }}</span>
          <span class="tag">{{ g.type }}</span>
        </div>
        <div class="card-sub">{{ g.memberCount }} 人 · {{ g.full ? '已满员' : '还差 ' + (g.capacity - g.memberCount) + ' 人' }}</div>
        <div class="card-sub muted ellipsis">{{ g.desc }}</div>
        <div class="bar" style="margin-top:12px"><i :style="{ width: Math.min(100, Math.round(g.memberCount / g.capacity * 100)) + '%' }"></i></div>
        <div class="row between" style="margin-top:12px">
          <span class="tiny muted">群主：{{ g.ownerName }}</span>
          <template v-if="g.requestStatus === '待审批'">
            <button class="btn btn-outline btn-sm" disabled>申请审批中</button>
          </template>
          <template v-else-if="g.requestStatus === '已通过'">
            <button class="btn btn-primary btn-sm" @click.stop="$router.push('/chat/' + g.id)">进入群聊</button>
          </template>
          <template v-else>
            <button class="btn btn-primary btn-sm" :disabled="g.full" @click.stop="requestJoin(g)">
              {{ g.full ? '已满员' : '申请加入' }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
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
const loading = ref(true);

const recs = ref([]);
const recLoading = ref(true);

async function load() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (selected.value.length) params.set('tags', selected.value.join(','));
    params.set('sort', sort.value);
    list.value = await api.get('/invites?' + params.toString());
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

async function loadRecs() {
  recLoading.value = true;
  try {
    const all = await api.get('/groups/recs/list');
    recs.value = all.slice(0, 4);
  } catch (e) {
    ui.toast(e.message);
  } finally {
    recLoading.value = false;
  }
}

function toggleTag(t) {
  const i = selected.value.indexOf(t);
  if (i >= 0) selected.value.splice(i, 1);
  else selected.value.push(t);
  load();
}

function goDetail(inv) {
  router.push('/invite/' + inv.id);
}

async function action(inv) {
  if (inv.ownerId === auth.user?.id) {
    router.push('/invite/' + inv.id);
    return;
  }
  if (inv.relation === 'joined') {
    if (inv.privateChatId) router.push('/pchat/' + inv.privateChatId);
    else if (inv.groupId) router.push('/chat/' + inv.groupId);
    return;
  }
  if (inv.oneToOne) {
    if (!confirm('接受这条一对一邀约？接受后会直接和对方建立私聊。')) return;
    try {
      const r = await api.post('/invites/' + inv.id + '/accept');
      ui.toast('已接受邀约，开始和对方沟通吧');
      router.push('/pchat/' + r.chatId);
    } catch (e) {
      ui.toast(e.message);
    }
  } else {
    try {
      await api.post('/invites/' + inv.id + '/apply');
      ui.toast('申请已发出，等待发起人确认');
      load();
    } catch (e) {
      ui.toast(e.message);
    }
  }
}

async function requestJoin(g) {
  try {
    await api.post('/groups/' + g.id + '/join-request');
    ui.toast('申请已提交，等待群成员审批');
    loadRecs();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(() => { load(); loadRecs(); });
watch(sort, load);
</script>
