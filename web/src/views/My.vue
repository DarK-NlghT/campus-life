<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">我的</div>
      <div class="ps">资料、邀约、二手与评价的统一入口</div>
    </div>
    <div class="single">
      <div class="row" style="gap:14px">
        <span class="avatar lg">{{ (auth.user?.name || '?').charAt(0) }}</span>
        <div style="flex:1">
          <div style="font-size:20px;font-weight:700">{{ auth.user?.name }}</div>
          <div class="muted" style="margin-top:2px">{{ auth.user?.college }} · {{ auth.user?.account }}</div>
          <div class="item-tags">
            <span v-for="t in auth.tags" :key="t" class="tag">{{ t }}</span>
          </div>
        </div>
        <button class="btn btn-ghost btn-sm" @click="$router.push('/profile')">编辑资料</button>
      </div>
      <div class="divider"></div>
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat"><div class="n">{{ stats.myInvites }}</div><div class="l">我发起的邀约</div></div>
        <div class="stat"><div class="n">{{ stats.joinedInvites }}</div><div class="l">我参与的邀约</div></div>
        <div class="stat"><div class="n">{{ stats.score ?? '—' }}</div><div class="l">综合评分</div></div>
        <div class="stat"><div class="n">{{ stats.onSale }}</div><div class="l">在售商品</div></div>
      </div>

      <div class="divider"></div>
      <div class="tiny" style="margin-bottom:4px">我的搭子</div>
      <div class="row between" style="padding:13px 2px;border-bottom:1px dashed var(--line);cursor:pointer" @click="$router.push('/my/invites')">
        <div><div style="font-size:14.5px;font-weight:600">我的邀约</div><div class="tiny">我发起与参与的活动</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between" style="padding:13px 2px;border-bottom:1px dashed var(--line);cursor:pointer" @click="$router.push('/reviews')">
        <div><div style="font-size:14.5px;font-weight:600">评价中心</div><div class="tiny">收到的匿名评价与我发出的评价</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>

      <div class="tiny" style="margin:18px 0 4px">我的交易</div>
      <div class="row between" style="padding:13px 2px;border-bottom:1px dashed var(--line);cursor:pointer" @click="$router.push('/my/trade')">
        <div><div style="font-size:14.5px;font-weight:600">我的二手</div><div class="tiny">卖出、买入、咨询与收藏</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between" style="padding:13px 2px;border-bottom:1px dashed var(--line);cursor:pointer" @click="$router.push('/sell')">
        <div><div style="font-size:14.5px;font-weight:600">发布商品</div><div class="tiny">拍照上传，填写自提点</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>

      <div class="tiny" style="margin:18px 0 4px">账号</div>
      <div class="row between" style="padding:13px 2px;border-bottom:1px dashed var(--line);cursor:pointer" @click="$router.push('/profile')">
        <div><div style="font-size:14.5px;font-weight:600">个人资料</div><div class="tiny">学号、学院、兴趣标签与简介</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div v-if="auth.user?.role === 'admin'" class="row between" style="padding:13px 2px;cursor:pointer" @click="$router.push('/admin/dashboard')">
        <div><div style="font-size:14.5px;font-weight:600">管理后台</div><div class="tiny">用户、活动、举报、敏感词管理</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useAuth } from '../stores/auth';

const auth = useAuth();
const stats = computed(() => auth.stats || {});

onMounted(() => auth.fetchMe().catch(() => {}));
</script>
