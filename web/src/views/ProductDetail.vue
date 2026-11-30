<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/market')">← 返回市场</div>
    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>
    <template v-else-if="p">
      <div class="page-head" style="margin-top:6px">
        <div class="pt">商品详情</div>
        <div class="ps">确认成色与自提点后再下单</div>
      </div>
      <div class="single">
        <div class="gallery">
          <img v-if="p.images.length" :src="p.images[active]" :alt="p.title">
          <span v-else class="glyph">{{ p.category.charAt(0) }}</span>
        </div>
        <div class="img-grid" v-if="p.images.length > 1">
          <div v-for="(img, i) in p.images" :key="img" class="img-item" :style="{ outline: i === active ? '2px solid var(--blue)' : 'none' }" @click="active = i">
            <img :src="img" alt="商品图">
          </div>
        </div>

        <div class="row between" style="margin-top:16px;align-items:flex-start">
          <div class="item-title">{{ p.title }}</div>
          <span style="font-size:22px;font-weight:700;color:var(--blue);white-space:nowrap">¥{{ p.price.toFixed(2) }}</span>
        </div>
        <div class="item-tags">
          <span class="tag">{{ p.category }}</span>
          <span class="tag">{{ p.cond }}</span>
          <span class="status" :class="p.status === '在售' ? 'done' : 'cancel'">{{ p.status }}</span>
        </div>

        <div class="divider"></div>
        <div class="kv"><span class="k">自提地点</span><span class="v">{{ p.pickup }}<template v-if="pickupInfo[p.pickup]">（{{ pickupInfo[p.pickup].loc }}）<br><span class="tiny">开放时间 {{ pickupInfo[p.pickup].open }}</span></template></span></div>
        <div class="kv"><span class="k">卖家</span><span class="v">{{ p.seller_name }}（{{ maskSid(p.seller_account) }}）</span></div>
        <div class="kv"><span class="k">商品描述</span><span class="v" style="max-width:70%">{{ p.description || '暂无描述' }}</span></div>
        <div class="row between" style="margin-top:14px">
          <span class="tiny">留言咨询 {{ p.questionCount }} 条</span>
          <span class="link" @click="$router.push('/product/' + p.id + '/qa')">去看留言 →</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px">
          <template v-if="!p.isMine">
            <button v-if="p.status === '在售'" class="btn btn-primary btn-block" @click="showBuy = true">立即下单付款</button>
            <button v-else class="btn btn-outline btn-block" disabled>商品{{ p.status }}</button>
            <button class="btn btn-ghost btn-block" @click="contactSeller">联系卖家</button>
            <button class="btn btn-outline btn-block" @click="toggleFav">{{ p.favored ? '取消收藏' : '我想要（收藏）' }}</button>
          </template>
          <template v-else>
            <button class="btn btn-primary btn-block" @click="$router.push('/sell/' + p.id)">修改商品信息</button>
            <button v-if="p.status === '在售'" class="btn btn-ghost btn-block" @click="markSold">标记为已售出</button>
            <button v-if="p.status === '在售'" class="btn btn-danger btn-block" @click="offShelf">下架商品</button>
          </template>
          <button class="btn btn-outline btn-block" @click="showReport = true">举报该商品</button>
        </div>
      </div>

      <div v-if="showBuy" class="modal-mask" @click.self="showBuy = false">
        <div class="modal">
          <h3>确认下单付款</h3>
          <div class="kv" style="margin-top:12px"><span class="k">商品</span><span class="v">{{ p.title }}</span></div>
          <div class="kv"><span class="k">价格</span><span class="v" style="color:var(--blue);font-weight:700">¥{{ p.price.toFixed(2) }}</span></div>
          <div class="kv"><span class="k">自提点</span><span class="v">{{ p.pickup }}</span></div>
          <p class="mp">付款后商品状态变为已售出，请在 3 日内到自提点完成线下交接。</p>
          <div class="modal-actions">
            <button class="btn btn-outline" @click="showBuy = false">取消</button>
            <button class="btn btn-primary" :disabled="buying" @click="buy">确认付款</button>
          </div>
        </div>
      </div>
    </template>

    <ReportModal v-if="showReport && p" :target-type="'product'" :target-id="p.id" :target-title="'商品 · ' + p.title" @close="showReport = false" />
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';
import ReportModal from '../components/ReportModal.vue';
import { maskSid } from '../utils';
import { useUi } from '../stores/ui';

const route = useRoute();
const router = useRouter();
const ui = useUi();
const p = ref(null);
const loading = ref(true);
const active = ref(0);
const showBuy = ref(false);
const showReport = ref(false);
const buying = ref(false);
const pickupInfo = {
  '3号驿站': { loc: '图书馆北门旁', open: '8:00—21:00' },
  '食堂门口': { loc: '一食堂正门右侧', open: '7:00—20:00' },
  '图书馆北门': { loc: '图书馆北侧出入口', open: '8:00—22:00' }
};

async function load() {
  loading.value = true;
  try {
    p.value = await api.get('/products/' + route.params.id);
    active.value = 0;
  } catch (e) {
    ui.toast(e.message);
    router.push('/market');
  } finally {
    loading.value = false;
  }
}

async function toggleFav() {
  try {
    const r = await api.post('/products/' + p.value.id + '/favorite');
    p.value.favored = r.favored;
    ui.toast(r.favored ? '已加入收藏' : '已取消收藏');
  } catch (e) {
    ui.toast(e.message);
  }
}

async function buy() {
  buying.value = true;
  try {
    await api.post('/products/' + p.value.id + '/buy');
    showBuy.value = false;
    ui.toast('付款成功，商品已售出');
    load();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    buying.value = false;
  }
}

async function contactSeller() {
  try {
    const r = await api.post('/trade/start', { productId: p.value.id });
    router.push('/trade/' + r.id);
  } catch (e) {
    ui.toast(e.message);
  }
}

async function markSold() {
  if (!confirm('标记为已售出？')) return;
  try {
    await api.post('/products/' + p.value.id + '/sold');
    ui.toast('已标记售出');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function offShelf() {
  if (!confirm('下架后其他同学将无法看到该商品，确定下架？')) return;
  try {
    await api.post('/products/' + p.value.id + '/off');
    ui.toast('商品已下架');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
</script>
