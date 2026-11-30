<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">校园二手跳蚤市场</div>
      <div class="ps">浏览校内二手商品，留言咨询后站内沟通自提</div>
    </div>

    <div class="filters">
      <input v-model.trim="kw" placeholder="搜索商品名称" style="flex:1;min-width:180px;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none" @keydown.enter="load">
      <button class="btn btn-primary btn-sm" @click="load">搜索</button>
      <span class="spacer"></span>
      <button class="btn btn-primary btn-sm" @click="$router.push('/sell')">发布商品</button>
    </div>
    <div class="filters">
      <span v-for="c in cats" :key="c" class="chip" :class="{ on: category === c }" @click="pickCat(c)">{{ c }}</span>
      <select v-model="sort" @change="load" style="padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:12.5px;color:var(--gray)">
        <option value="latest">最新发布</option>
        <option value="price">价格从低到高</option>
      </select>
      <label class="check-row"><input type="checkbox" v-model="onlySale" @change="load"> 仅看在售</label>
      <button class="link" style="font-size:12.5px" @click="reset">重置筛选</button>
      <span class="spacer"></span>
      <span class="index-badge">共 {{ list.length }} 件</span>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">没有符合条件的商品，试试清空筛选</div></div>

    <div v-else class="grid3">
      <div v-for="p in list" :key="p.id" class="single card-item product-card" @click="$router.push('/product/' + p.id)">
        <div class="thumb prod-thumb">
          <img v-if="p.images.length" :src="p.images[0]" :alt="p.title">
          <span v-else class="glyph">{{ (p.category || '商').charAt(0) }}</span>
          <span class="status prod-badge" :class="p.status === '在售' ? 'done' : 'cancel'">{{ p.status }}</span>
        </div>
        <div class="pt-row">
          <div class="card-title ellipsis" style="margin-top:0">{{ p.title }}</div>
        </div>
        <div class="card-sub">¥{{ p.price.toFixed(2) }}</div>
        <div class="card-sub muted">{{ p.category }} · 自提点：{{ p.pickup }}</div>
        <div class="row between" style="margin-top:10px">
          <span class="tiny muted">留言数量：{{ p.questionCount || 0 }}</span>
          <span class="link" @click.stop="$router.push('/product/' + p.id)">查看详情 ›</span>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import api from '../api';
import { useUi } from '../stores/ui';

const ui = useUi();
const cats = ref(['全部']);
const category = ref('全部');
const kw = ref('');
const sort = ref('latest');
const onlySale = ref(false);
const list = ref([]);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (category.value !== '全部') params.set('category', category.value);
    if (kw.value) params.set('kw', kw.value);
    params.set('sort', sort.value);
    if (onlySale.value) params.set('onlyOnSale', '1');
    list.value = await api.get('/products?' + params.toString());
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function pickCat(c) {
  category.value = c;
  load();
}

function reset() {
  kw.value = '';
  category.value = '全部';
  sort.value = 'latest';
  onlySale.value = false;
  load();
}

onMounted(async () => {
  try {
    const listCats = await api.get('/products/categories');
    cats.value = ['全部', ...listCats];
  } catch { /* ignore */ }
  load();
});
</script>
