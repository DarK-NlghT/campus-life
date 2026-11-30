<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">校园生活助手</div>
      <div class="ps">校内身份闭环 · 搭子结伴与二手交易都在这里完成</div>
    </div>
    <div class="single">
      <div class="tiny" style="letter-spacing:2px;color:#8AA0B6">CAMPUS LIFE</div>
      <div style="font-size:23px;font-weight:700;color:var(--navy);margin:6px 0 18px">今天想做什么？</div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="entry" @click="$router.push('/plaza')">
          <div class="ei">搭</div>
          <div style="flex:1">
            <div class="et">搭子匹配</div>
            <div class="ed">发布邀约、按标签匹配，成功后站内建群沟通</div>
            <div class="ed" style="color:var(--blue);margin-top:5px">{{ inviteCount }} 条邀约可参与 · 我参与的 {{ joined }} 条</div>
          </div>
          <span class="ea">去看看 →</span>
        </div>
        <div class="entry" @click="$router.push('/market')">
          <div class="ei">淘</div>
          <div style="flex:1">
            <div class="et">二手交易市场</div>
            <div class="ed">校内自提、留言咨询，教材数码生活用品一站找</div>
            <div class="ed" style="color:var(--blue);margin-top:5px">{{ productCount }} 件在售 · 支持按分类筛选</div>
          </div>
          <span class="ea">去逛逛 →</span>
        </div>
        <!-- 醒目日历入口 -->
        <div class="entry entry-cal" @click="$router.push('/calendar')">
          <div class="ei" style="background:linear-gradient(135deg,#2F91DA,#0067C5);color:#fff">
            <div style="font-size:10px;line-height:1;margin-bottom:2px">日历</div>
            <div style="font-size:18px;font-weight:800;line-height:1">{{ todayDay }}</div>
          </div>
          <div style="flex:1">
            <div class="et">邀约日历</div>
            <div class="ed">按日期查看我发起和参与的所有邀约安排</div>
            <div class="ed" style="color:var(--blue);margin-top:5px">
              {{ totalInvites }} 条邀约 · {{ upcoming }} 条即将开始
            </div>
          </div>
          <span class="ea">打开日历 →</span>
        </div>
      </div>
      <div class="notice" style="margin-top:20px">
        本平台仅对本校在校学生开放，账号与学号绑定；所有聊天、留言与评价均在站内完成，不提供校外入口。
      </div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';
import { useAuth } from '../stores/auth';

const router = useRouter();
const auth = useAuth();
const inviteCount = ref(0);
const joined = ref(0);
const productCount = ref(0);
const calendarData = ref({ list: [] });

const todayDay = computed(() => new Date().getDate());
const totalInvites = computed(() => calendarData.value.list.length);
const upcoming = computed(() => {
  const now = new Date();
  return calendarData.value.list.filter(i => new Date(i.time) >= now && i.status !== '已完成' && i.status !== '已取消').length;
});

onMounted(async () => {
  if (auth.user?.role === 'admin') {
    router.replace('/admin/dashboard');
    return;
  }
  try {
    const [invites, products, mine, cal] = await Promise.all([
      api.get('/invites'),
      api.get('/products'),
      api.get('/invites/mine?type=joined'),
      api.get('/invites/calendar').catch(() => ({ list: [] }))
    ]);
    inviteCount.value = invites.length;
    joined.value = mine.length;
    productCount.value = products.filter(p => p.status === '在售').length;
    calendarData.value = cal;
  } catch { /* ignore */ }
});
</script>
