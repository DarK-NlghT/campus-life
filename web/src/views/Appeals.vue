<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head">
      <div class="pt">我的申诉</div>
      <div class="ps">对已进行的账号处理（临时禁用 / 封号）发起申诉，管理员将尽快核实处理</div>
    </div>

    <div class="single" v-if="auth.user">
      <div class="kv">
        <span class="k">当前账号状态</span>
        <span class="v"><span class="status" :class="statusCls(auth.user.status)">{{ auth.user.status }}</span></span>
      </div>
      <div class="kv" v-if="auth.user.banUntil">
        <span class="k">解封时间</span>
        <span class="v">{{ fmtDateTime(auth.user.banUntil) }}</span>
      </div>
    </div>

    <div class="single tight" style="margin-top:12px">
      <div class="h3">发起申诉</div>
      <div class="field" style="margin-top:8px">
        <label>申诉类型</label>
        <select v-model="form.type" style="width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;outline:none">
          <option>禁言申诉</option>
          <option>封号申诉</option>
          <option>交易申诉</option>
          <option>其他申诉</option>
        </select>
      </div>
      <div class="field" style="margin-top:10px">
        <label>申诉原因</label>
        <textarea v-model.trim="form.reason" placeholder="请详细说明情况，便于管理员核实（必填，最多 300 字）" maxlength="300"></textarea>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:4px">
        <button class="btn btn-primary btn-sm" :disabled="submitting" @click="submit">{{ submitting ? '提交中…' : '提交申诉' }}</button>
      </div>
    </div>

    <div class="single tight" style="margin-top:12px">
      <div class="h3">申诉记录</div>
      <div v-if="!list.length" class="empty">暂无申诉记录</div>
      <div v-for="a in list" :key="a.id" class="appeal-item">
        <div class="row between">
          <span style="font-weight:600">{{ a.type }}</span>
          <span class="status" :class="statusCls(a.status)">{{ a.status }}</span>
        </div>
        <div class="tiny muted">{{ fmtDateTime(a.created_at) }}</div>
        <div style="margin-top:4px">{{ a.reason }}</div>
        <div class="notice" v-if="a.status !== '待处理'" style="margin-top:6px">处理结论：{{ a.opinion || '—' }}</div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import api from '../api';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';
import { fmtDateTime, statusCls } from '../utils';

const auth = useAuth();
const ui = useUi();
const list = ref([]);
const submitting = ref(false);
const form = reactive({ type: '禁言申诉', reason: '' });

async function load() {
  try {
    list.value = await api.get('/appeals/mine');
  } catch (e) {
    ui.toast(e.message);
  }
}

async function submit() {
  if (!form.reason) { ui.toast('请填写申诉原因'); return; }
  submitting.value = true;
  try {
    await api.post('/appeals', { type: form.type, reason: form.reason });
    ui.toast('申诉已提交，请等待管理员处理');
    form.reason = '';
    load();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.appeal-item {
  padding: 12px 0;
  border-bottom: 1px solid var(--line, #E6ECF3);
}
.appeal-item:last-child {
  border-bottom: none;
}
</style>
