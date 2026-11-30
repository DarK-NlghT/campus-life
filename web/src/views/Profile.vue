<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">个人资料</div>
      <div class="ps">仅展示与匹配相关的信息，修改后即时生效</div>
    </div>
    <div class="single">
      <div class="row" style="gap:16px;align-items:flex-start">
        <div class="avatar lg avatar-edit" @click="$refs.avatarInput.click()">
          <img v-if="form.avatar" :src="form.avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%">
          <span v-else>{{ (auth.user?.name || '?').charAt(0) }}</span>
          <div class="avatar-mask">更换头像</div>
        </div>
        <input ref="avatarInput" type="file" accept="image/*" style="display:none" @change="onAvatar">
        <div>
          <div style="font-size:20px;font-weight:700">{{ auth.user?.name }}</div>
          <div class="muted">{{ auth.user?.college }} · {{ auth.user?.account }}</div>
          <div v-if="form.avatar" class="tiny link" style="margin-top:6px" @click="form.avatar = null; avatarChanged = true">移除头像</div>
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
          <label>兴趣标签（点击选中/取消，最多 8 个；也可以自定义添加）</label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <span v-for="t in allTags" :key="t" class="chip" :class="{ on: form.tags.includes(t) }" @click="toggleTag(t)">{{ t }}</span>
          </div>
          <div class="row" style="gap:8px;margin-top:10px">
            <input v-model.trim="newTag" @keydown.enter="addTag" placeholder="自定义标签，例如：桌游、摄影、吉他" style="flex:1;padding:8px 12px;border:1px solid var(--line);border-radius:10px;outline:none;font-size:13px" maxlength="16">
            <button class="btn btn-outline btn-sm" :disabled="!newTag" @click="addTag">+ 添加</button>
          </div>
          <div v-if="customTags.length" style="margin-top:8px">
            <div class="tiny muted" style="margin-bottom:6px">我添加的：</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <span v-for="t in customTags" :key="'c'+t" class="chip" :class="{ on: form.tags.includes(t) }" @click="toggleTag(t)">{{ t }} <span class="chip-close" @click.stop="removeCustom(t)">×</span></span>
            </div>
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
import { compressImage } from '../upload';

const auth = useAuth();
const ui = useUi();
const router = useRouter();
const allTags = ref(['干饭', '自习', '跑步', '球类', '早睡', '社牛', '认人']);
const customTags = ref([]);  // 用户自己添加的标签
const newTag = ref('');
const form = reactive({ name: '', college: '', bio: '', tags: [], avatar: null });
const error = ref('');
const saving = ref(false);
const avatarChanged = ref(false);

function toggleTag(t) {
  const i = form.tags.indexOf(t);
  if (i >= 0) form.tags.splice(i, 1);
  else {
    if (form.tags.length >= 8) { ui.toast('最多选择 8 个标签'); return; }
    form.tags.push(t);
  }
}

function addTag() {
  const v = newTag.value.trim();
  if (!v) return;
  if (v.length > 16) { ui.toast('标签不超过 16 字'); return; }
  if (allTags.value.includes(v) || customTags.value.includes(v)) { ui.toast('标签已存在'); return; }
  customTags.value.push(v);
  if (!form.tags.includes(v)) form.tags.push(v);
  newTag.value = '';
}

function removeCustom(t) {
  customTags.value = customTags.value.filter(x => x !== t);
  form.tags = form.tags.filter(x => x !== t);
}

async function onAvatar(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await compressImage(file, 800, 0.85);
    form.avatar = dataUrl;
    avatarChanged.value = true;
  } catch (err) {
    ui.toast('头像处理失败：' + err.message);
  }
}

async function save() {
  error.value = '';
  if (!form.name) { error.value = '姓名不能为空'; return; }
  saving.value = true;
  try {
    const payload = { name: form.name, college: form.college, bio: form.bio, tags: form.tags };
    if (avatarChanged.value) payload.avatar = form.avatar;
    await api.put('/auth/me', payload);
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
    form.avatar = data.user.avatar;
    // 已保存的标签里不是预设的，都算自定义标签
    customTags.value = data.tags.filter(t => !allTags.value.includes(t));
  } catch (e) {
    ui.toast(e.message);
  }
});
</script>
