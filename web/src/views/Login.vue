<template>
  <div class="login-wrap">
    <div class="login-brand">
      <span class="brand-mark">校</span>
      <div><div class="n">校园生活助手</div><div class="s">搭子结伴匹配 · 校内二手交易</div></div>
    </div>
    <div class="login-card">
      <h2>{{ mode === 'login' ? '统一身份认证' : '注册新账号' }}</h2>
      <div class="sub">{{ mode === 'login' ? '请使用校内身份账号登录' : '注册后即可发布邀约和商品' }}</div>

      <div class="auth-tabs">
        <div class="auth-tab" :class="{ on: mode === 'login' }" @click="switchMode('login')">账号登录</div>
        <div class="auth-tab" :class="{ on: mode === 'register' }" @click="switchMode('register')">注册账号</div>
      </div>

      <div v-if="mode === 'login'" class="auth-roles">
        <div class="ar" :class="{ on: role === 'user' }" @click="role = 'user'">普通用户</div>
        <div class="ar" :class="{ on: role === 'admin' }" @click="role = 'admin'">管理员</div>
      </div>

      <form @submit.prevent="submit">
        <div class="field">
          <label>{{ mode === 'register' ? '学号（账号）' : role === 'admin' ? '管理员账号' : '学号' }}</label>
          <input class="input" v-model.trim="account" :placeholder="role === 'admin' && mode === 'login' ? '请输入管理员账号' : '请输入学号'" autocomplete="off">
        </div>
        <div class="field">
          <label>密码</label>
          <input class="input" v-model.trim="password" type="password" placeholder="请输入密码">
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
        </template>

        <div class="form-error" v-if="error">{{ error }}</div>
        <button class="btn btn-primary btn-block" style="margin-top:16px" :disabled="loading">
          {{ loading ? '处理中…' : mode === 'login' ? (role === 'admin' ? '进入管理后台' : '登录') : '注册并登录' }}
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
  loading.value = true;
  try {
    let user;
    if (mode.value === 'login') {
      user = await auth.login(account.value, password.value);
      if (role.value === 'admin' && user.role !== 'admin') {
        error.value = '该账号不是管理员，请切换到普通用户登录';
        auth.logout();
        return;
      }
    } else {
      user = await auth.register({
        account: account.value, password: password.value,
        name: name.value, college: college.value
      });
    }
    ui.toast('欢迎，' + user.name);
    router.push(user.role === 'admin' ? '/admin/dashboard' : '/home');
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
</script>
