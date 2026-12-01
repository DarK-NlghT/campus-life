<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/plaza')">← 返回搭子广场</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <template v-else-if="invite">
      <div class="page-head" style="margin-top:6px">
        <div class="pt">邀约详情</div>
        <div class="ps">确认时间地点与标签后，再发起匹配申请</div>
      </div>
      <div class="single">
        <div class="row between" style="align-items:flex-start">
          <span class="status" :class="statusCls(invite.status)">{{ invite.status }}</span>
          <span class="score" style="font-size:28px">{{ invite.match }}<small>% 匹配</small></span>
        </div>
        <div class="item-title" style="margin-top:14px;font-size:21px">{{ invite.title }}</div>
        <div style="margin-top:6px">
          <span v-if="invite.oneToOne" class="tag tag-blue">一对一邀约</span>
          <span v-else class="tag" style="background:#E8F7EE;color:#1E9E5A">多人邀约 · 需 {{ invite.count }} 人</span>
        </div>
        <div class="item-sub">发起人：{{ invite.ownerName }} · {{ invite.ownerCollege }}</div>
        <div class="divider"></div>
        <div class="kv"><span class="k">活动类型</span><span class="v">{{ invite.type }}</span></div>
        <div class="kv"><span class="k">活动时间</span><span class="v">{{ invite.time }}</span></div>
        <div class="kv"><span class="k">集合地点</span><span class="v">{{ invite.place }}</span></div>
        <div class="kv"><span class="k">需要人数</span><span class="v">{{ invite.count }} 人（已确认 {{ invite.approvedCount + 1 }} 人）</span></div>
        <div class="kv"><span class="k">标签</span><span class="v">{{ invite.tags.join('、') }}</span></div>
        <div class="kv"><span class="k">备注</span><span class="v" style="max-width:66%">{{ invite.note || '暂无备注' }}</span></div>

        <div class="item-tags">
          <span v-for="m in invite.members" :key="m.id" class="tag">{{ m.name }}{{ m.role === 'owner' ? ' · 发起人' : '' }}</span>
        </div>

        <div class="notice" style="margin-top:18px">
          <template v-if="invite.status === '已完成'">
            本次邀约已由发起人标记为完成。你可以去「评价中心」给一起参与的搭子们互评一下。
          </template>
          <template v-else-if="invite.status === '已取消'">
            本次邀约已取消。
          </template>
          <template v-else-if="invite.oneToOne">
            这是一对一搭子邀约：不创建群聊，对方接受后双方直接进入一对一私聊沟通具体安排。
          </template>
          <template v-else>
            匹配通过后系统自动拉你进活动群聊，群内聊天和提醒实时同步。
          </template>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px">
          <template v-if="invite.isOwner">
            <button class="btn btn-outline btn-block" disabled>我发起的活动</button>
            <router-link v-if="invite.privateChatId" :to="'/pchat/' + invite.privateChatId" class="btn btn-ghost btn-block">进入一对一私聊</router-link>
            <router-link v-if="invite.groupId" :to="'/chat/' + invite.groupId" class="btn btn-ghost btn-block">进入活动群聊</router-link>
            <template v-if="invite.status === '已匹配'">
              <button class="btn btn-primary btn-block" @click="completeInvite">✓ 标记邀约完成（通知大家互评）</button>
            </template>
            <template v-else-if="invite.status === '招募中'">
              <button class="btn btn-outline btn-block" disabled>等待同学加入…</button>
              <button class="btn btn-danger btn-block" @click="cancelInvite">取消邀约</button>
            </template>
          </template>
          <template v-else>
            <button v-if="invite.relation === 'joined'" class="btn btn-outline btn-block" disabled>{{ invite.oneToOne ? '已接受邀约' : invite.appliedStatus === '已通过' ? '已加入本次活动' : '已申请 · 等待确认' }}</button>
            <button v-else-if="invite.oneToOne" class="btn btn-primary btn-block" @click="accept">接受邀约（直接私聊）</button>
            <button v-else-if="invite.status === '招募中'" class="btn btn-primary btn-block" @click="apply">发起匹配申请</button>
            <router-link v-if="invite.groupId && invite.relation !== 'other'" :to="'/chat/' + invite.groupId" class="btn btn-ghost btn-block">进入活动群聊</router-link>
            <router-link v-if="invite.privateChatId && !invite.isOwner" :to="'/pchat/' + invite.privateChatId" class="btn btn-ghost btn-block">进入一对一私聊</router-link>
            <button v-if="invite.relation === 'joined' && invite.status === '已完成'" class="btn btn-ghost btn-block" @click="$router.push('/reviews')">去评价中心给搭子互评</button>
          </template>

          <button class="btn btn-outline btn-block" @click="showReport = true">举报该邀约</button>
        </div>

        <template v-if="invite.isOwner && invite.applications && invite.applications.length">
          <div class="divider"></div>
          <div class="h3" style="margin-bottom:8px">收到的申请</div>
          <div v-for="a in invite.applications" :key="a.id" class="row between" style="padding:12px 0;border-bottom:1px dashed var(--line)">
            <div class="row" style="gap:10px">
              <span class="avatar">{{ a.name.charAt(0) }}</span>
              <div>
                <div style="font-size:13.5px;font-weight:600">{{ a.name }}</div>
                <div class="tiny">{{ a.college }} · {{ a.status }}</div>
              </div>
            </div>
            <div class="row" style="gap:6px" v-if="a.status === '待确认'">
              <button class="btn btn-primary btn-sm" @click="decide(a.id, 'approve')">通过</button>
              <button class="btn btn-outline btn-sm" @click="decide(a.id, 'reject')">拒绝</button>
            </div>
            <span v-else class="status" :class="statusCls(a.status)">{{ a.status }}</span>
          </div>
        </template>
      </div>
    </template>

    <ReportModal v-if="showReport && invite" :target-type="'invite'" :target-id="invite.id" :target-title="'邀约 · ' + invite.title" @close="showReport = false" />
    <ReviewModal v-if="showReview && invite" :invite-id="invite.id" @close="showReview = false" @done="load" />
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';
import ReportModal from '../components/ReportModal.vue';
import ReviewModal from '../components/ReviewModal.vue';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';

const route = useRoute();
const router = useRouter();
const ui = useUi();
const invite = ref(null);
const loading = ref(true);
const showReport = ref(false);
const showReview = ref(false);

async function load() {
  loading.value = true;
  try {
    invite.value = await api.get('/invites/' + route.params.id);
  } catch (e) {
    ui.toast(e.message);
    router.push('/plaza');
  } finally {
    loading.value = false;
  }
}

async function apply() {
  try {
    await api.post('/invites/' + invite.value.id + '/apply');
    ui.toast('申请已发出，等待发起人确认');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function accept() {
  if (!confirm('接受这条一对一邀约？接受后会直接和对方建立私聊。')) return;
  try {
    const r = await api.post('/invites/' + invite.value.id + '/accept');
    ui.toast('已接受邀约，开始和对方沟通吧');
    router.push('/pchat/' + r.chatId);
  } catch (e) {
    ui.toast(e.message);
  }
}

async function decide(id, action) {
  try {
    await api.post('/invites/applications/' + id + '/decision', { action });
    ui.toast(action === 'approve' ? '已通过申请，对方已加入群聊' : '已拒绝该申请');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

function cancelInvite() {
  if (!confirm('取消这条邀约？取消后活动群聊会归档。')) return;
  api.post('/invites/' + invite.value.id + '/cancel')
    .then(() => { ui.toast('邀约已取消'); load(); })
    .catch(e => ui.toast(e.message));
}

function completeInvite() {
  if (!confirm('确认标记本次邀约为完成？完成后会通知参与的同学可以互评。')) return;
  api.post('/invites/' + invite.value.id + '/complete')
    .then(() => { ui.toast('已标记完成！'); load(); })
    .catch(e => ui.toast(e.message));
}

onMounted(load);
</script>
