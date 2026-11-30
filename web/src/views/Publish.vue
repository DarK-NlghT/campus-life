<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/plaza')">← 返回搭子广场</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">发布结伴邀约</div>
      <div class="ps">填写活动信息与标签，发布后自动创建活动群聊</div>
    </div>
    <form class="single" @submit.prevent="submit">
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
        <div class="field">
          <label>需要人数（含自己）</label>
          <input v-model.number="form.count" type="number" min="2" max="20">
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
        <div class="field full" v-if="form.count > 2">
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
        <button type="submit" class="btn btn-primary" :disabled="submitting">{{ submitting ? '发布中…' : '确认发布并建群' }}</button>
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

const form = reactive({
  title: '',
  type: '干饭',
  count: 2,
  date: defaultDate,
  time: '18:00',
  place: '',
  tags: ['干饭'],
  note: '',
  groupType: '临时'
});
const error = ref('');
const submitting = ref(false);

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
  submitting.value = true;
  try {
    const data = await api.post('/invites', form);
    if (data.groupId) {
      ui.toast('邀约发布成功，群聊已建成');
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
