<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my/trade')">← 返回我的二手</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">{{ isEdit ? '修改商品信息' : '发布二手商品' }}</div>
      <div class="ps">填写信息、上传实物照片并选择校内自提点</div>
    </div>
    <form class="single" @submit.prevent="submit">
      <div class="form-grid">
        <div class="field full">
          <label>商品名称</label>
          <input v-model.trim="form.title" placeholder="例如：高数教材（第七版）">
        </div>
        <div class="field">
          <label>商品分类</label>
          <select v-model="form.category">
            <option v-for="c in cats" :key="c">{{ c }}</option>
          </select>
        </div>
        <div class="field">
          <label>价格（元）</label>
          <input v-model.number="form.price" type="number" min="0" step="0.01">
        </div>
        <div class="field">
          <label>新旧程度</label>
          <select v-model="form.cond">
            <option v-for="c in conditions" :key="c">{{ c }}</option>
          </select>
        </div>
        <div class="field">
          <label>校内自提点</label>
          <select v-model="form.pickup">
            <option v-for="c in pickups" :key="c">{{ c }}</option>
          </select>
        </div>
        <div class="field full">
          <label>商品描述</label>
          <textarea v-model.trim="form.description" placeholder="补充成色、配件、出售原因等"></textarea>
        </div>
        <div class="field full">
          <label>商品图片（最多 6 张，支持 jpg/png，单张 5MB 内）</label>
          <div class="upload-box" @click="fileInput.click()">{{ uploading ? '上传中…' : '点击上传商品照片，可多选' }}</div>
          <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onFiles">
          <div class="img-grid" v-if="form.images.length">
            <div class="img-item" v-for="(img, i) in form.images" :key="img">
              <img :src="img" alt="商品图">
              <span class="del" @click="form.images.splice(i, 1)">×</span>
            </div>
          </div>
        </div>
      </div>
      <div class="form-error" v-if="error">{{ error }}</div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" @click="$router.push('/my/trade')">取消</button>
        <button type="submit" class="btn btn-primary" :disabled="submitting">{{ submitting ? '保存中…' : isEdit ? '保存修改' : '确认上架' }}</button>
      </div>
    </form>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';
import { uploadImages } from '../upload';
import { useUi } from '../stores/ui';

const route = useRoute();
const router = useRouter();
const ui = useUi();
const isEdit = computed(() => !!route.params.id);
const cats = ref(['书籍教材', '电子数码', '生活用品', '运动器材', '其他']);
const conditions = ['全新', '九成新', '八成新', '七成新及以下'];
const pickups = ['3号驿站', '食堂门口', '图书馆北门'];
const fileInput = ref(null);
const uploading = ref(false);
const submitting = ref(false);
const error = ref('');
const form = reactive({
  title: '', category: '书籍教材', price: 0, cond: '九成新',
  pickup: '3号驿站', description: '', images: []
});

async function onFiles(e) {
  const files = e.target.files;
  if (!files || !files.length) return;
  uploading.value = true;
  error.value = '';
  try {
    const paths = await uploadImages(files, 'product');
    form.images.push(...paths);
    if (form.images.length > 6) form.images = form.images.slice(0, 6);
  } catch (err) {
    error.value = err.message;
  } finally {
    uploading.value = false;
    e.target.value = '';
  }
}

async function submit() {
  error.value = '';
  if (!form.title) { error.value = '请填写商品名称'; return; }
  if (form.price === '' || isNaN(form.price) || form.price < 0) { error.value = '请填写有效价格'; return; }
  submitting.value = true;
  try {
    if (isEdit.value) {
      await api.put('/products/' + route.params.id, form);
      ui.toast('商品信息已更新');
    } else {
      await api.post('/products', form);
      ui.toast('商品已上架展示');
    }
    router.push('/my/trade');
  } catch (e) {
    error.value = e.message;
  } finally {
    submitting.value = false;
  }
}

onMounted(async () => {
  try {
    const list = await api.get('/products/categories');
    if (list.length) cats.value = list;
  } catch { /* ignore */ }
  if (isEdit.value) {
    try {
      const p = await api.get('/products/' + route.params.id);
      if (!p.isMine) {
        ui.toast('只能修改自己的商品');
        router.push('/market');
        return;
      }
      Object.assign(form, {
        title: p.title, category: p.category, price: p.price, cond: p.cond,
        pickup: p.pickup, description: p.description, images: p.images.slice()
      });
    } catch (e) {
      ui.toast(e.message);
      router.push('/my/trade');
    }
  }
});
</script>
