<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">我的</div>
      <div class="ps">资料、邀约、二手与评价的统一入口</div>
    </div>
    <div class="single">
      <div class="row" style="gap:14px">
        <UserAvatar :user-id="auth.user?.id" :name="auth.user?.name" :avatar="auth.user?.avatar" size="lg" />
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
      <!-- 可点击的统计卡片 -->
      <div class="stats" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat clickable" @click="$router.push('/my/invites')">
          <div class="n">{{ ready ? stats.myInvites : '—' }}</div><div class="l">我发起的邀约</div>
        </div>
        <div class="stat clickable" @click="$router.push('/my/invites')">
          <div class="n">{{ ready ? stats.joinedInvites : '—' }}</div><div class="l">我参与的邀约</div>
        </div>
        <div class="stat clickable" @click="$router.push('/reviews')">
          <div class="n">{{ ready ? (stats.score ?? '—') : '—' }}</div><div class="l">综合评分</div>
        </div>
        <div class="stat clickable" @click="$router.push('/my/trade')">
          <div class="n">{{ ready ? stats.onSale : '—' }}</div><div class="l">在售商品</div>
        </div>
      </div>

      <div class="divider"></div>
      <div class="tiny" style="margin-bottom:4px">我的搭子</div>
      <div class="row between click-row" @click="$router.push('/my/invites')">
        <div><div style="font-size:14.5px;font-weight:600">我的邀约</div><div class="tiny">我发起与参与的活动</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between click-row" @click="$router.push('/calendar')">
        <div><div style="font-size:14.5px;font-weight:600">邀约日历</div><div class="tiny">按日期查看我所有的邀约安排</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between click-row" @click="$router.push('/my/buddies')">
        <div><div style="font-size:14.5px;font-weight:600">我的历史搭子</div><div class="tiny">查看一起完成过邀约的同学</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between click-row" @click="$router.push('/reviews')">
        <div><div style="font-size:14.5px;font-weight:600">评价中心</div><div class="tiny">收到的匿名评价与我发出的评价</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>

      <div class="tiny" style="margin:18px 0 4px">我的交易</div>
      <div class="row between click-row" @click="$router.push('/my/trade')">
        <div><div style="font-size:14.5px;font-weight:600">我的二手</div><div class="tiny">卖出、买入、咨询与收藏</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between click-row" @click="$router.push('/sell')">
        <div><div style="font-size:14.5px;font-weight:600">发布商品</div><div class="tiny">拍照上传，填写自提点</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>

      <div class="tiny" style="margin:18px 0 4px">账号</div>
      <div v-if="auth.user && auth.user.status !== '正常'" style="background:#FFF7ED;border-radius:12px;padding:14px;margin-bottom:6px">
        <div style="font-size:14.5px;font-weight:600;color:#B26A00">
          账号状态：{{ auth.user.status }}<template v-if="auth.user.banUntil">（至 {{ fmtDateTime(auth.user.banUntil) }}）</template>
        </div>
        <div v-if="auth.user.banReason" style="margin-top:6px;font-size:13.5px;color:#8A5A20;line-height:1.6">
          <span style="font-weight:600">封禁理由：</span>{{ auth.user.banReason }}
        </div>
        <div v-if="auth.user.banEvidence && auth.user.banEvidence.length" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
          <img v-for="(img, i) in auth.user.banEvidence" :key="i" :src="img" alt="封禁证据"
               style="width:70px;height:70px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid #FDE3A0"
               @click.stop="window.open(img, '_blank')">
        </div>
        <div class="row between" style="margin-top:10px">
          <span class="tiny">对处理结果有异议？</span>
          <button class="btn btn-sm btn-outline" style="border-color:#E6B26A;color:#B26A00" @click="$router.push('/appeals')">点此发起申诉</button>
        </div>
      </div>
      <div class="row between click-row" @click="$router.push('/appeals')">
        <div><div style="font-size:14.5px;font-weight:600">我的申诉</div><div class="tiny">对临时禁用 / 封号等处理发起申诉，查看处理结果</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div class="row between click-row" @click="$router.push('/profile')">
        <div><div style="font-size:14.5px;font-weight:600">个人资料</div><div class="tiny">头像、学号、学院、兴趣标签与简介</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
      <div v-if="auth.user?.role === 'admin'" class="row between click-row" @click="$router.push('/admin/dashboard')">
        <div><div style="font-size:14.5px;font-weight:600">管理后台</div><div class="tiny">用户、活动、举报、敏感词管理</div></div>
        <span style="color:#9AAFC4">›</span>
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useAuth } from '../stores/auth';
import { fmtDateTime } from '../utils';
import UserAvatar from '../components/UserAvatar.vue';

const auth = useAuth();
const stats = computed(() => auth.stats || {});
const ready = computed(() => auth.loaded && auth.stats && Object.keys(auth.stats).length > 0);
let timer = null;

function refresh() {
  auth.fetchMe().catch(() => {});
}

function onVisible() {
  if (document.visibilityState === 'visible') refresh();
}

onMounted(() => {
  refresh();
  // 定时刷新，保证四个数字随实际操作实时变化
  timer = setInterval(refresh, 5000);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', onVisible);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
  window.removeEventListener('focus', refresh);
  document.removeEventListener('visibilitychange', onVisible);
});
</script>
