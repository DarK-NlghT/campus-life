<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/plaza')">← 返回搭子广场</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">发布结伴邀约</div>
      <div class="ps">先选邀约模式，多人模式将自动创建活动群聊</div>
    </div>
    <form class="single" @submit.prevent="submit">
      <!-- 邀约模式选择：多人 / 一对一，入口一目了然 -->
      <div class="mode-row">
        <button type="button" class="mode-card" :class="{ on: mode === 'multi' }" @click="setMode('multi')">
          <div class="mode-ico">👥</div>
          <div class="mode-name">多人邀约</div>
          <div class="mode-desc">建群组队，多人申请加入，满员自动截止</div>
        </button>
        <button type="button" class="mode-card" :class="{ on: mode === 'one' }" @click="setMode('one')">
          <div class="mode-ico">👤</div>
          <div class="mode-name">一对一邀约</div>
          <div class="mode-desc">只找 1 个搭子，对方接受后进入私聊</div>
        </button>
      </div>

      <div class="form-grid">
        <div class="field full">
          <label>邀约标题</label>
          <input v-model.trim="form.title" placeholder="例如：晚饭找干饭搭子">
        </div>
        <div class="field">
          <label>活动类型</label>
          <select v-model="form.type">
            <option v-for="t in types" :key="t">{{ t }}</option>
          </select>
        </div>
        <div class="field" v-if="mode === 'multi'">
          <label>需要人数（含自己，3-20）</label>
          <input v-model.number="form.count" type="number" min="3" max="20">
        </div>
        <div class="field">
          <label>活动日期</label>
          <input v-model="form.date" type="date">
        </div>
        <div class="field">
          <label>活动时间</label>
          <input v-model="form.time" type="time">
        </div>
        <div class="field full">
          <label>集合地点</label>
          <input v-model.trim="form.place" placeholder="例如：三食堂一楼">
        </div>
        <div class="field full">
          <label>标签多选</label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <span v-for="t in allTags" :key="t" class="chip" :class="{ on: form.tags.includes(t) }" @click="toggleTag(t)">{{ t }}</span>
          </div>
        </div>
        <div class="field full">
          <label>备注</label>
          <textarea v-model.trim="form.note" placeholder="补充活动要求或注意事项"></textarea>
        </div>
        <div class="field full" v-if="mode === 'multi'">
          <label>群聊类型</label>
          <div class="radio-row">
            <label><input type="radio" value="临时" v-model="form.groupType"> 临时群聊（活动结束后解散）</label>
            <label><input type="radio" value="长久" v-model="form.groupType"> 长久群聊（结束后保留）</label>
          </div>
        </div>
        <div class="notice" v-else style="grid-column:1/-1">
          只找 1 个人：发布后<strong>不创建群聊</strong>，对方点击「接受邀约」后，你们直接进入一对一私聊沟通。
        </div>
      </div>
      <div class="form-error" v-if="error">{{ error }}</div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" @click="$router.push('/plaza')">取消</button>
        <button type="submit" class="btn btn-primary" :disabled="submitting">{{ submitting ? '发布中…' : (mode === 'multi' ? '确认发布并建群' : '确认发布') }}</button>
      </div>
    </form>
  </main>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useUi } from '../stores/ui';

const router = useRouter();
const ui = useUi();
const types = ['干饭', '自习', '跑步健身', '球类', '其他'];
const allTags = ['干饭', '自习', '跑步', '球类', '早睡', '社牛', '认人'];
const today = new Date();
const pad = n => String(n).padStart(2, '0');
const defaultDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

const mode = ref('multi');
const form = reactive({
  title: '',
  type: '干饭',
  count: 4,
  date: defaultDate,
  time: '18:00',
  place: '',
  tags: ['干饭'],
  note: '',
  groupType: '临时'
});
const error = ref('');
const submitting = ref(false);

function setMode(m) {
  mode.value = m;
  if (m === 'one') form.count = 2;
  else if (!form.count || form.count < 3) form.count = 4;
}

function toggleTag(t) {
  const i = form.tags.indexOf(t);
  if (i >= 0) form.tags.splice(i, 1);
  else form.tags.push(t);
}

async function submit() {
  error.value = '';
  if (!form.title || !form.place || !form.date || !form.time) {
    error.value = '请完整填写标题、日期、时间与集合地点';
    return;
  }
  if (mode.value === 'multi' && (!form.count || form.count < 3 || form.count > 20)) {
    error.value = '多人邀约人数需在 3-20 之间';
    return;
  }
  submitting.value = true;
  try {
    // 后端读取 needCount 字段，这里显式映射，避免字段名不一致导致人数被忽略
    const payload = { ...form, needCount: mode.value === 'one' ? 2 : form.count };
    const data = await api.post('/invites', payload);
    if (data.groupId) {
      ui.toast('多人邀约发布成功，群聊已建成，等待同学申请加入');
      router.push('/chat/' + data.groupId);
    } else {
      ui.toast('一对一邀约已发布，等待同学接受');
      router.push('/invite/' + data.id);
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.mode-row { display: flex; gap: 12px; margin-bottom: 16px; }
.mode-card {
  flex: 1; text-align: left; padding: 14px 16px;
  border: 1.5px solid var(--line, #E6ECF3); border-radius: 14px;
  background: #fff; cursor: pointer; transition: all .15s; font-family: inherit;
}
.mode-card.on {
  border-color: var(--primary, #3B6FD4); background: #EEF3FF;
  box-shadow: 0 2px 10px rgba(59, 111, 212, .12);
}
.mode-ico { font-size: 24px; }
.mode-name { font-weight: 700; font-size: 15px; margin-top: 6px; color: var(--ink, #1F2A37); }
.mode-desc { font-size: 12px; color: var(--gray, #8A97A6); margin-top: 3px; line-height: 1.5; }
</style>
