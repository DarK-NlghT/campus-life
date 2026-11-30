<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">评价中心</div>
      <div class="ps">收到的匿名评价汇总，与我发出的评价各自独立</div>
    </div>
    <div class="seg">
      <button :class="{ on: tab === 'received' }" @click="switchTab('received')">我收到的</button>
      <button :class="{ on: tab === 'sent' }" @click="switchTab('sent')">我发出的</button>
    </div>

    <div style="margin-top:16px">
      <template v-if="tab === 'received'">
        <div class="single" v-if="received">
          <template v-if="received.count">
            <div class="row" style="gap:12px;align-items:flex-end">
              <div class="score">{{ received.score }}</div>
              <div class="muted" style="padding-bottom:3px">综合评分</div>
            </div>
            <div class="muted" style="margin-top:8px">来自 {{ received.count }} 条匿名评价</div>
            <div class="divider"></div>
            <div class="kv" v-for="b in bars" :key="b.label">
              <span class="k" style="width:80px">{{ b.label }}</span>
              <span class="v" style="flex:1"><div class="bar"><i :style="{ width: (b.value / 5 * 100) + '%' }"></i></div></span>
              <span class="tiny" style="width:30px;text-align:right">{{ b.value }}</span>
            </div>
            <div style="margin-top:16px">
              <div class="tiny" style="margin-bottom:8px">标签分布（汇总，不含单条来源）</div>
              <span v-for="t in received.tags" :key="t" class="tag" style="margin:4px 6px 0 0">{{ t }}</span>
            </div>
            <div class="notice" style="margin-top:18px">
              匿名评价一经生效不可修改；你只能看到综合评分、三项分项与标签分布，看不到评价人、时间与文字内容。
            </div>
          </template>
          <div v-else class="empty">还没有收到评价，完成一次搭子活动后就会有同学来评价你</div>
        </div>
      </template>

      <template v-else>
        <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
        <div v-else-if="!sent.length" class="single"><div class="empty">还没有发出过评价</div></div>
        <template v-else>
          <div class="single">
            <div class="row between">
              <div class="row" style="gap:10px">
                <span class="avatar">{{ cur.reviewee_name.charAt(0) }}</span>
                <div>
                  <div style="font-weight:600">{{ cur.reviewee_name }}</div>
                  <div class="tiny">{{ cur.invite_title }}</div>
                </div>
              </div>
              <span class="status" :class="cur.status === '已生效' ? 'done' : 'wait'">{{ cur.status }}</span>
            </div>
            <div class="divider"></div>
            <div class="kv"><span class="k">守时</span><span class="v"><span v-for="i in 5" :key="i" :style="{ color: i <= cur.punctual ? '#B26A00' : '#DCE3EC', fontSize: '18px' }">★</span></span></div>
            <div class="kv"><span class="k">相处体验</span><span class="v"><span v-for="i in 5" :key="i" :style="{ color: i <= cur.feeling ? '#B26A00' : '#DCE3EC', fontSize: '18px' }">★</span></span></div>
            <div class="kv"><span class="k">履约完成</span><span class="v"><span v-for="i in 5" :key="i" :style="{ color: i <= cur.promise ? '#B26A00' : '#DCE3EC', fontSize: '18px' }">★</span></span></div>
            <div class="notice" style="margin-top:16px"><b>我填写的文字（仅我可见）：</b><br>{{ cur.note || '—' }}</div>
            <div class="row" style="margin-top:16px;justify-content:flex-end">
              <button v-if="cur.status !== '已生效'" class="btn btn-primary btn-sm" @click="openEdit">修改并生效</button>
              <span v-else class="tiny">已生效，不可修改</span>
            </div>
          </div>
          <Pager v-model="idx" :total="sent.length" label="条评价" />
        </template>
      </template>
    </div>

    <div v-if="editing" class="modal-mask" @click.self="editing = false">
      <div class="modal">
        <h3>修改评价 · {{ cur.reviewee_name }}</h3>
        <div class="kv"><span class="k">守时</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= eP ? '#B26A00' : '#DCE3EC' }" @click="eP = i">★</span></span></div>
        <div class="kv"><span class="k">相处体验</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= eF ? '#B26A00' : '#DCE3EC' }" @click="eF = i">★</span></span></div>
        <div class="kv"><span class="k">履约完成</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= eC ? '#B26A00' : '#DCE3EC' }" @click="eC = i">★</span></span></div>
        <div class="field" style="margin-top:12px">
          <label>我填写的文字（仅我可见）</label>
          <textarea v-model.trim="eNote"></textarea>
        </div>
        <div class="form-error" v-if="editError">{{ editError }}</div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="editing = false">取消</button>
          <button class="btn btn-primary" @click="saveEdit">保存并生效</button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import Pager from '../components/Pager.vue';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';

const auth = useAuth();
const ui = useUi();
const tab = ref('received');
const received = ref(null);
const sent = ref([]);
const idx = ref(0);
const loading = ref(true);
const editing = ref(false);
const eP = ref(0);
const eF = ref(0);
const eC = ref(0);
const eNote = ref('');
const editError = ref('');

const cur = computed(() => sent.value[idx.value] || {});
const bars = computed(() => received.value ? [
  { label: '守时', value: received.value.punctual || 0 },
  { label: '相处体验', value: received.value.feeling || 0 },
  { label: '履约完成', value: received.value.promise || 0 }
] : []);

async function loadReceived() {
  try {
    received.value = await api.get('/reviews/received');
  } catch (e) {
    ui.toast(e.message);
  }
}

async function loadSent() {
  loading.value = true;
  try {
    sent.value = await api.get('/reviews/sent');
    idx.value = 0;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function switchTab(t) {
  tab.value = t;
  if (t === 'received') loadReceived();
  else loadSent();
}

function openEdit() {
  eP.value = cur.value.punctual;
  eF.value = cur.value.feeling;
  eC.value = cur.value.promise;
  eNote.value = cur.value.note;
  editError.value = '';
  editing.value = true;
}

async function saveEdit() {
  if (!eP.value || !eF.value || !eC.value) { editError.value = '三项评分均为必填'; return; }
  try {
    await api.put('/reviews/' + cur.value.id, {
      punctual: eP.value, feeling: eF.value, promise: eC.value, note: eNote.value
    });
    editing.value = false;
    ui.toast('评价已修改并生效');
    loadSent();
  } catch (e) {
    editError.value = e.message;
  }
}

onMounted(() => {
  loadReceived();
  loadSent();
});
</script>
