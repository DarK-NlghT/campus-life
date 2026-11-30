<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">二手跳蚤市场</div>
      <div class="ps">校内自提、留言咨询，逐条查看商品</div>
    </div>

    <div class="filters">
      <input v-model.trim="kw" placeholder="搜索商品名称" style="flex:1;min-width:180px;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none" @keydown.enter="load">
      <button class="btn btn-primary btn-sm" @click="load">搜索</button>
      <button class="btn btn-outline btn-sm" @click="reset">重置</button>
    </div>
    <div class="filters">
      <span v-for="c in cats" :key="c" class="chip" :class="{ on: category === c }" @click="pickCat(c)">{{ c }}</span>
      <select v-model="sort" @change="load" style="padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:12.5px;color:var(--gray)">
        <option value="latest">最新发布</option>
        <option value="price">价格从低到高</option>
      </select>
      <label class="check-row"><input type="checkbox" v-model="onlySale" @change="load"> 仅看在售</label>
      <span class="spacer"></span>
      <span class="index-badge">共 {{ list.length }} 件</span>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!list.length" class="single"><div class="empty">没有符合条件的商品，试试清空筛选</div></div>
    <template v-else>
      <div class="single">
        <div class="row between" style="align-items:flex-start">
          <span class="status" :class="cur.status === '在售' ? 'done' : 'cancel'">{{ cur.status }}</span>
          <span style="font-size:21px;font-weight:700;color:var(--blue)">¥{{ cur.price.toFixed(2) }}</span>
        </div>
        <div class="row between" style="margin-top:10px">
          <div class="item-title">{{ cur.title }}</div>
          <span style="font-size:24px;cursor:pointer;line-height:1" :style="{ color: cur.favored ? '#E0413A' : '#C6D2DF' }" @click="toggleFav(cur)">{{ cur.favored ? '♥' : '♡' }}</span>
        </div>
        <div class="item-sub">{{ cur.category }} · {{ cur.cond }} · {{ cur.pickup }} 自提</div>
        <div class="thumb" style="margin-top:16px">
          <img v-if="cur.images.length" :src="cur.images[0]" :alt="cur.title">
          <span v-else class="glyph">{{ cur.category.charAt(0) }}</span>
        </div>
        <div class="kv" style="margin-top:8px"><span class="k">商品描述</span><span class="v" style="max-width:70%">{{ cur.description || '暂无描述' }}</span></div>
        <div class="kv"><span class="k">留言咨询</span><span class="v">{{ cur.questionCount }} 条</span></div>
        <div class="kv"><span class="k">卖家</span><span class="v">{{ cur.seller_name }}</span></div>
        <div class="row" style="margin-top:18px;justify-content:flex-end;gap:8px">
          <button class="btn btn-outline btn-sm" @click="$router.push('/product/' + cur.id + '/qa')">留言区</button>
          <button class="btn btn-primary btn-sm" @click="$router.push('/product/' + cur.id)">查看详情</button>
        </div>
      </div>
      <Pager v-model="idx" :total="list.length" label="件商品" />
    </template>

    <div class="row between" style="margin-top:18px">
      <button class="btn btn-primary" @click="$router.push('/sell')">发布商品</button>
      <button class="btn btn-outline" @click="$router.push('/my/trade')">我的商品</button>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import Pager from '../components/Pager.vue';
import { useUi } from '../stores/ui';

const ui = useUi();
const cats = ref(['全部']);
const category = ref('全部');
const kw = ref('');
const sort = ref('latest');
const onlySale = ref(false);
const list = ref([]);
const idx = ref(0);
const loading = ref(true);
const cur = computed(() => list.value[idx.value] || { images: [], category: '' });

async function load() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (category.value !== '全部') params.set('category', category.value);
    if (kw.value) params.set('kw', kw.value);
    params.set('sort', sort.value);
    if (onlySale.value) params.set('onlyOnSale', '1');
    list.value = await api.get('/products?' + params.toString());
    idx.value = 0;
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

async function toggleFav(p) {
  try {
    const r = await api.post('/products/' + p.id + '/favorite');
    p.favored = r.favored;
    ui.toast(r.favored ? '已加入收藏' : '已取消收藏');
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(async () => {
  try {
    const listCats = await api.get('/products/categories');
    cats.value = ['全部', ...listCats];
  } catch { /* ignore */ }
  load();
});
</script>
