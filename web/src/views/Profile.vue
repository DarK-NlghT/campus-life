<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">个人资料</div>
      <div class="ps">仅展示与匹配相关的信息，修改后即时生效</div>
    </div>
    <div class="single">
      <div class="row" style="gap:16px">
        <span class="avatar lg">{{ (auth.user?.name || '?').charAt(0) }}</span>
        <div>
          <div style="font-size:20px;font-weight:700">{{ auth.user?.name }}</div>
          <div class="muted">{{ auth.user?.college }} · {{ auth.user?.account }}</div>
        </div>
      </div>
      <div class="divider"></div>

      <div class="form-grid">
        <div class="field">
          <label>姓名</label>
          <input v-model.trim="form.name">
        </div>
        <div class="field">
          <label>学院</label>
          <input v-model.trim="form.college">
        </div>
        <div class="field full">
          <label>兴趣标签</label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <span v-for="t in allTags" :key="t" class="chip" :class="{ on: form.tags.includes(t) }" @click="toggleTag(t)">{{ t }}</span>
          </div>
        </div>
        <div class="field full">
          <label>个人简介</label>
          <textarea v-model.trim="form.bio" placeholder="一句话介绍自己，例如常去自习、喜欢打球"></textarea>
        </div>
      </div>
      <div class="form-error" v-if="error">{{ error }}</div>
      <div class="form-actions">
        <button class="btn btn-primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存资料' }}</button>
      </div>
    </div>
  </main>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';

const auth = useAuth();
const ui = useUi();
const router = useRouter();
const allTags = ref(['干饭', '自习', '跑步', '球类', '早睡', '社牛', '认人']);
const form = reactive({ name: '', college: '', bio: '', tags: [] });
const error = ref('');
const saving = ref(false);

function toggleTag(t) {
  const i = form.tags.indexOf(t);
  if (i >= 0) form.tags.splice(i, 1);
  else form.tags.push(t);
}

async function save() {
  error.value = '';
  if (!form.name) { error.value = '姓名不能为空'; return; }
  saving.value = true;
  try {
    await api.put('/auth/me', form);
    await auth.fetchMe();
    ui.toast('资料已更新');
    router.push('/my');
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  try {
    const data = await api.get('/auth/me');
    form.name = data.user.name;
    form.college = data.user.college;
    form.bio = data.user.bio;
    form.tags = data.tags.slice();
  } catch (e) {
    ui.toast(e.message);
  }
});
</script>
