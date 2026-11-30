<template>
  <div class="login-wrap">
    <div class="login-brand">
      <span class="brand-mark">校</span>
      <div><div class="n">校园生活助手</div><div class="s">搭子结伴匹配 · 校内二手交易</div></div>
    </div>
    <div class="login-card">
      <h2>{{ titleMap[mode] }}</h2>
      <div class="sub">{{ subMap[mode] }}</div>

      <div class="auth-tabs">
        <div class="auth-tab" :class="{ on: mode === 'login' }" @click="switchMode('login')">账号登录</div>
        <div class="auth-tab" :class="{ on: mode === 'register' }" @click="switchMode('register')">注册账号</div>
        <div class="auth-tab" :class="{ on: mode === 'reset' }" @click="switchMode('reset')">忘记密码</div>
      </div>

      <div v-if="mode === 'login'" class="auth-roles">
        <div class="ar" :class="{ on: role === 'user' }" @click="role = 'user'">普通用户</div>
        <div class="ar" :class="{ on: role === 'admin' }" @click="role = 'admin'">管理员</div>
      </div>

      <form @submit.prevent="submit">
        <div class="field">
          <label>{{ labelMap[mode].account }}</label>
          <input class="input" v-model.trim="account" :placeholder="phMap[mode].account" autocomplete="off">
        </div>

        <template v-if="mode === 'register'">
          <div class="field">
            <label>姓名</label>
            <input class="input" v-model.trim="name" placeholder="请输入真实姓名">
          </div>
          <div class="field">
            <label>学院</label>
            <input class="input" v-model.trim="college" placeholder="例如：信息工程学院">
          </div>
          <div class="field">
            <label>密码</label>
            <input class="input" v-model.trim="password" type="password" placeholder="至少 6 位">
          </div>
        </template>

        <template v-else-if="mode === 'reset'">
          <div class="field">
            <label>姓名</label>
            <input class="input" v-model.trim="name" placeholder="注册时填写的真实姓名">
          </div>
          <div class="field">
            <label>新密码</label>
            <input class="input" v-model.trim="password" type="password" placeholder="至少 6 位">
          </div>
        </template>

        <template v-else>
          <div class="field">
            <label>密码</label>
            <input class="input" v-model.trim="password" type="password" placeholder="请输入密码">
          </div>
        </template>

        <div class="form-error" v-if="error">{{ error }}</div>
        <div class="notice" v-if="mode === 'reset'" style="margin-bottom:14px">
          通过学号 + 真实姓名验证身份后即可重置密码。如忘记姓名，请联系管理员。
        </div>
        <button class="btn btn-primary btn-block" style="margin-top:16px" :disabled="loading">
          {{ loading ? '处理中…' : labelMap[mode].submit }}
        </button>
      </form>

      <p class="tiny center" style="margin-top:18px;line-height:1.8">
        演示账号：学生 20244590 / 123456（另有 20244591、20244592、20244593）<br>管理员 20244585 / 123456
      </p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';

const auth = useAuth();
const ui = useUi();
const router = useRouter();

const mode = ref('login');
const role = ref('user');
const account = ref('');
const password = ref('');
const name = ref('');
const college = ref('信息工程学院');
const error = ref('');
const loading = ref(false);

const titleMap = { login: '统一身份认证', register: '注册新账号', reset: '重置密码' };
const subMap = {
  login: '请使用校内身份账号登录',
  register: '注册后即可发布邀约和商品',
  reset: '通过学号 + 姓名验证身份后重置'
};
const labelMap = {
  login: { account: role.value === 'admin' ? '管理员账号' : '学号', submit: role.value === 'admin' ? '进入管理后台' : '登录' },
  register: { account: '学号（账号）', submit: '注册并登录' },
  reset: { account: '学号', submit: '重置密码' }
};
const phMap = {
  login: { account: role.value === 'admin' ? '请输入管理员账号' : '请输入学号' },
  register: { account: '请输入学号' },
  reset: { account: '请输入学号' }
};

function switchMode(m) {
  mode.value = m;
  error.value = '';
}

async function submit() {
  error.value = '';
  if (!account.value || !password.value) {
    error.value = '请输入账号和密码';
    return;
  }
  if (mode.value === 'register' && !name.value) {
    error.value = '请填写姓名';
    return;
  }
  if (mode.value === 'reset' && !name.value) {
    error.value = '请填写真实姓名';
    return;
  }
  loading.value = true;
  try {
    if (mode.value === 'login') {
      const user = await auth.login(account.value, password.value);
      if (role.value === 'admin' && user.role !== 'admin') {
        error.value = '该账号不是管理员，请切换到普通用户登录';
        auth.logout();
        return;
      }
      ui.toast('欢迎，' + user.name);
      router.push(user.role === 'admin' ? '/admin/dashboard' : '/home');
    } else if (mode.value === 'register') {
      const user = await auth.register({
        account: account.value, password: password.value,
        name: name.value, college: college.value
      });
      ui.toast('欢迎，' + user.name);
      router.push('/home');
    } else if (mode.value === 'reset') {
      await api.post('/auth/reset-password', {
        account: account.value, name: name.value, newPassword: password.value
      });
      ui.toast('密码已重置，请使用新密码登录');
      mode.value = 'login';
      password.value = '';
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
</script>
