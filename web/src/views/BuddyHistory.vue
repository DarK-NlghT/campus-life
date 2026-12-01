<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">我的历史搭子</div>
      <div class="ps">一起参与过已匹配/已完成邀约的同学，可直接匿名评价</div>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">还没有匹配过搭子，去广场逛逛吧</div></div>

    <div v-else class="single">
      <div v-for="(b, i) in list" :key="i" class="buddy-card">
        <div class="row" style="gap:14px">
          <div class="avatar lg" v-if="!b.avatar" :style="{ background: 'linear-gradient(135deg,#2F91DA,#0067C5)' }">{{ (b.name || '?').charAt(0) }}</div>
          <img v-else class="avatar lg" :src="b.avatar" style="object-fit:cover">
          <div style="flex:1;min-width:0">
            <div style="font-size:16px;font-weight:700">{{ b.name }}</div>
            <div class="muted" style="font-size:12.5px">{{ b.college }} · {{ b.account }}</div>
            <div class="tiny" style="margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              {{ b.type }}：{{ b.inviteTitle || b.group_name }} {{ b.startTime || b.invite_time ? '· ' + (b.startTime || b.invite_time).slice(0, 16) : '' }}
            </div>
          </div>
          <div class="row" style="gap:8px;flex:none">
            <button class="btn btn-outline btn-sm" @click="chatWith(b)">联系</button>
            <button class="btn btn-primary btn-sm" @click="openReview(b)">评价</button>
          </div>
        </div>
        <div class="divider"></div>
      </div>
    </div>

    <!-- 匿名评价弹窗 -->
    <div v-if="reviewing" class="modal-mask" @click.self="reviewing = null">
      <div class="modal">
        <h3>匿名评价 · {{ reviewing.name }}</h3>
        <p class="mp">评分 0–5 星，评价完全匿名：对方不会收到任何提示，也看不到是谁评价的。</p>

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
        <div class="form-error" v-if="error">{{ error }}</div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="reviewing = null">取消</button>
          <button class="btn btn-primary" :disabled="submitting" @click="submitReview">{{ submitting ? '提交中…' : '匿名提交' }}</button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useUi } from '../stores/ui';

const ui = useUi();
const router = useRouter();
const loading = ref(true);
const list = ref([]);

const reviewing = ref(null);
const submitting = ref(false);
const error = ref('');
const form = reactive({ punctual: 0, feeling: 0, promise: 0, note: '' });
const starDefs = [
  { key: 'punctual', label: '守时' },
  { key: 'feeling', label: '相处体验' },
  { key: 'promise', label: '履约完成' }
];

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
    const pcs = await api.get('/private/list');
    const exist = pcs.find(c => c.peerName === b.name);
    if (exist) {
      router.push('/pchat/' + exist.id);
      return;
    }
    ui.toast('暂时没有和 ' + b.name + ' 的一对一私聊，可在邀约群聊中联系');
  } catch (e) {
    ui.toast(e.message);
  }
}

function openReview(b) {
  reviewing.value = b;
  form.punctual = 5;
  form.feeling = 5;
  form.promise = 5;
  form.note = '';
  error.value = '';
}

async function submitReview() {
  error.value = '';
  if (!form.punctual && !form.feeling && !form.promise) {
    error.value = '请至少给一项评分';
    return;
  }
  submitting.value = true;
  try {
    await api.post('/reviews/buddy', {
      revieweeId: reviewing.value.id,
      punctual: form.punctual,
      feeling: form.feeling,
      promise: form.promise,
      note: form.note
    });
    ui.toast('已匿名提交评价');
    reviewing.value = null;
  } catch (e) {
    error.value = e.message;
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
</script>
