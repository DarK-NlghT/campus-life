<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/messages')">← 返回消息</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <template v-else-if="group">
      <div class="page-head" style="margin-top:6px">
        <div class="pt">群资料</div>
        <div class="ps">成员、公告、入群审批与对外开放设置</div>
      </div>
      <div class="single">
        <div class="row between">
          <div class="row" style="gap:14px">
            <span class="avatar lg">{{ group.name.charAt(0) }}</span>
            <div>
              <div style="font-size:19px;font-weight:700">{{ group.name }}</div>
              <div class="tiny">{{ group.memberCount }} / {{ group.capacity }} 人 · 群主 {{ group.ownerName }}</div>
            </div>
          </div>
          <span class="status" :class="group.isOpen ? 'blue' : 'cancel'">{{ group.isOpen ? '对外开放' : '已关闭对外' }}</span>
        </div>

        <div class="divider"></div>
        <div class="h3" style="margin-bottom:12px">群成员</div>
        <div class="member-grid">
          <div v-for="m in group.members" :key="m.id" class="member">
            <span class="avatar">{{ m.name.charAt(0) }}</span>
            <div class="r">{{ m.name }}<br>{{ m.role === 'owner' ? '群主' : '成员' }}</div>
          </div>
        </div>

        <div class="kv" style="margin-top:16px"><span class="k">群公告</span><span class="v" style="max-width:68%">{{ group.announcement || '暂无公告' }}</span></div>
        <div class="kv"><span class="k">活动安排</span><span class="v">{{ group.activity || '待补充' }}</span></div>
        <div class="kv"><span class="k">入群方式</span><span class="v">{{ group.isOpen ? '申请后由群成员审批' : '已关闭，外部无法申请' }}</span></div>

        <template v-if="group.pendingRequests.length">
          <div class="divider"></div>
          <div class="h3" style="margin-bottom:8px">待审批的加入申请</div>
          <div v-for="r in group.pendingRequests" :key="r.id" class="row between" style="padding:12px 0;border-bottom:1px dashed var(--line)">
            <div class="row" style="gap:10px">
              <span class="avatar">{{ r.name.charAt(0) }}</span>
              <div>
                <div style="font-size:13.5px;font-weight:600">{{ r.name }}</div>
                <div class="tiny">{{ r.college }} · 申请时间 {{ r.created_at }}</div>
              </div>
            </div>
            <div class="row" style="gap:6px">
              <button class="btn btn-primary btn-sm" @click="decide(r.id, 'approve')">同意</button>
              <button class="btn btn-outline btn-sm" @click="decide(r.id, 'reject')">拒绝</button>
            </div>
          </div>
        </template>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px">
          <button v-if="group.isMember" class="btn btn-primary btn-block" @click="$router.push('/chat/' + group.id)">进入群聊</button>
          <template v-if="group.myRole === 'owner'">
            <div class="row between" style="padding:12px 0;border-bottom:1px dashed var(--line)">
              <span class="tiny">对外开放（关闭后从推荐中隐藏，外部无法申请加入）</span>
              <div class="switch" :class="{ on: group.isOpen }" @click="toggleOpen"></div>
            </div>
            <button class="btn btn-outline btn-block" @click="showEdit = true">修改群名 / 公告</button>
          </template>
          <button v-if="group.isMember" class="btn btn-danger btn-block" @click="leave">退出群聊</button>
        </div>
      </div>

      <div v-if="showEdit" class="modal-mask" @click.self="showEdit = false">
        <div class="modal">
          <h3>群设置</h3>
          <div class="field" style="margin:14px 0"><label>群名称</label><input v-model.trim="editName"></div>
          <div class="field"><label>群公告</label><textarea v-model.trim="editAnn"></textarea></div>
          <div class="modal-actions">
            <button class="btn btn-outline" @click="showEdit = false">取消</button>
            <button class="btn btn-primary" @click="saveEdit">保存</button>
          </div>
        </div>
      </div>
    </template>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';
import { useUi } from '../stores/ui';

const route = useRoute();
const router = useRouter();
const ui = useUi();
const group = ref(null);
const loading = ref(true);
const showEdit = ref(false);
const editName = ref('');
const editAnn = ref('');

async function load() {
  loading.value = true;
  try {
    group.value = await api.get('/groups/' + route.params.id);
    editName.value = group.value.name;
    editAnn.value = group.value.announcement;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

async function decide(id, action) {
  try {
    await api.post('/groups/join-requests/' + id + '/decision', { action });
    ui.toast(action === 'approve' ? '已同意加入，对方已进群' : '已拒绝该申请');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function toggleOpen() {
  try {
    await api.post('/groups/' + group.value.id + '/open', { open: !group.value.isOpen });
    ui.toast(group.value.isOpen ? '已关闭对外' : '已重新对外开放');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function saveEdit() {
  try {
    await api.put('/groups/' + group.value.id, { name: editName.value, announcement: editAnn.value });
    showEdit.value = false;
    ui.toast('群信息已更新');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

function leave() {
  if (!confirm('确定退出该群聊？退出后将不再接收群消息。')) return;
  api.post('/groups/' + group.value.id + '/leave')
    .then(() => { ui.toast('已退出群聊'); router.push('/messages'); })
    .catch(e => ui.toast(e.message));
}

onMounted(load);
</script>
