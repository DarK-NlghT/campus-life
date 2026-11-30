<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">我的二手</div>
      <div class="ps">卖出、买入、咨询与收藏分开管理</div>
    </div>
    <div class="seg">
      <button v-for="t in tabs" :key="t.key" :class="{ on: tab === t.key }" @click="switchTab(t.key)">{{ t.label }}</button>
    </div>

    <div style="margin-top:16px">
      <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
      <div v-else-if="!list.length" class="single"><div class="empty">{{ emptyText }}</div></div>
      <template v-else>
        <div class="single">
          <template v-if="tab === 'sell'">
            <div class="row between" style="align-items:flex-start">
              <span class="status" :class="cur.status === '在售' ? 'done' : 'cancel'">{{ cur.status }}</span>
              <span style="color:var(--blue);font-weight:700;font-size:18px">¥{{ cur.price.toFixed(2) }}</span>
            </div>
            <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
            <div class="item-sub">{{ cur.category }} · {{ cur.cond }} · 自提点 {{ cur.pickup }}</div>
            <div class="thumb sm" style="margin-top:16px">
              <img v-if="cur.images.length" :src="cur.images[0]" alt="商品图">
              <span v-else class="glyph">{{ cur.category.charAt(0) }}</span>
            </div>
            <div class="kv" style="margin-top:12px"><span class="k">留言咨询</span><span class="v">{{ cur.questionCount }} 条 <span class="link" @click="$router.push('/product/' + cur.id + '/qa')">查看</span></span></div>
            <div class="kv"><span class="k">商品描述</span><span class="v" style="max-width:68%">{{ cur.description || '暂无描述' }}</span></div>
            <div class="row" style="margin-top:18px;justify-content:flex-end;flex-wrap:wrap;gap:8px">
              <button class="btn btn-outline btn-sm" @click="$router.push('/product/' + cur.id)">查看商品</button>
              <button class="btn btn-outline btn-sm" @click="$router.push('/sell/' + cur.id)">修改信息</button>
              <button v-if="cur.status === '在售'" class="btn btn-ghost btn-sm" @click="markSold(cur)">标记售出</button>
              <button v-if="cur.status !== '已下架'" class="btn btn-danger btn-sm" @click="offShelf(cur)">下架</button>
            </div>
          </template>

          <template v-else-if="tab === 'buy'">
            <div class="row between">
              <span class="status" :class="statusCls(cur.status)">{{ cur.status }}</span>
              <span class="tiny">{{ cur.created_at }}</span>
            </div>
            <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
            <div class="item-sub">¥{{ cur.price.toFixed(2) }} · 自提点 {{ cur.pickup }} · 卖家 {{ cur.seller_name }}</div>
            <div class="notice" style="margin-top:16px">付款已完成，请在 3 日内到 {{ cur.pickup }} 与卖家完成线下交接。</div>
            <div class="row" style="margin-top:16px;justify-content:flex-end;gap:8px">
              <button class="btn btn-outline btn-sm" @click="$router.push('/product/' + cur.product_id)">查看商品</button>
              <button v-if="cur.status === '待自提'" class="btn btn-primary btn-sm" @click="confirmOrder(cur)">确认收货</button>
            </div>
          </template>

          <template v-else-if="tab === 'ask'">
            <div class="row between">
              <span class="status" :class="cur.reply ? 'done' : 'wait'">{{ cur.reply ? '已回复' : '等待卖家回复' }}</span>
              <span class="tiny">{{ cur.created_at }}</span>
            </div>
            <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
            <div class="notice" style="margin-top:14px">{{ cur.content }}</div>
            <div v-if="cur.reply" class="notice warn" style="margin-top:10px"><b>卖家回复：</b>{{ cur.reply }}</div>
            <div class="row" style="margin-top:16px;justify-content:flex-end">
              <button class="btn btn-outline btn-sm" @click="$router.push('/product/' + cur.product_id + '/qa')">查看留言</button>
            </div>
          </template>

          <template v-else>
            <div class="row between" style="align-items:flex-start">
              <span class="status" :class="cur.status === '在售' ? 'done' : 'cancel'">{{ cur.status }}</span>
              <span style="color:var(--blue);font-weight:700;font-size:18px">¥{{ cur.price.toFixed(2) }}</span>
            </div>
            <div class="item-title" style="margin-top:12px">{{ cur.title }}</div>
            <div class="item-sub">{{ cur.category }} · {{ cur.cond }} · {{ cur.pickup }}</div>
            <div class="thumb sm" style="margin-top:16px">
              <img v-if="cur.images.length" :src="cur.images[0]" alt="商品图">
              <span v-else class="glyph">{{ cur.category.charAt(0) }}</span>
            </div>
            <div class="row" style="margin-top:16px;justify-content:flex-end;gap:8px">
              <button class="btn btn-outline btn-sm" @click="$router.push('/product/' + cur.id)">查看详情</button>
              <button class="btn btn-danger btn-sm" @click="unfav(cur)">取消收藏</button>
            </div>
          </template>
        </div>
        <Pager v-model="idx" :total="list.length" label="项" />
      </template>
    </div>

    <div class="row between" style="margin-top:18px">
      <button class="btn btn-primary" @click="$router.push('/sell')">发布商品</button>
      <button class="btn btn-outline" @click="$router.push('/market')">去市场逛逛</button>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import Pager from '../components/Pager.vue';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';

const ui = useUi();
const tabs = [
  { key: 'sell', label: '我卖出的' },
  { key: 'buy', label: '我买入的' },
  { key: 'ask', label: '我咨询的' },
  { key: 'fav', label: '我收藏的' }
];
const tab = ref('sell');
const list = ref([]);
const idx = ref(0);
const loading = ref(true);
const cur = computed(() => list.value[idx.value] || { images: [], category: '' });
const emptyText = computed(() => ({
  sell: '还没有发布过商品',
  buy: '还没有购买记录',
  ask: '还没有发出过咨询留言',
  fav: '还没有收藏商品'
}[tab.value]));

async function load() {
  loading.value = true;
  try {
    if (tab.value === 'sell') list.value = await api.get('/products/mine');
    else if (tab.value === 'buy') list.value = await api.get('/products/orders');
    else if (tab.value === 'ask') list.value = await api.get('/products/questions/mine');
    else list.value = await api.get('/products/favorites');
    idx.value = 0;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function switchTab(t) {
  tab.value = t;
  load();
}

async function markSold(p) {
  if (!confirm('标记为已售出？')) return;
  try {
    await api.post('/products/' + p.id + '/sold');
    ui.toast('已标记售出');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function offShelf(p) {
  if (!confirm('确定下架该商品？')) return;
  try {
    await api.post('/products/' + p.id + '/off');
    ui.toast('商品已下架');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function confirmOrder(o) {
  try {
    await api.post('/trade/orders/' + o.id + '/confirm');
    ui.toast('已确认收货，交易完成');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function unfav(p) {
  try {
    await api.post('/products/' + p.id + '/favorite');
    ui.toast('已取消收藏');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
</script>
