<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/my')">← 返回我的</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">邀约日历</div>
      <div class="ps">按日期查看我发起和参与的所有邀约，点击日期查看当天安排</div>
    </div>

    <div v-if="loading" class="single mt12"><div class="empty">加载中…</div></div>

    <template v-else>
      <div class="single cal-panel">
        <!-- 顶部信息 + 月份切换 -->
        <div class="cal-top">
          <div class="cal-today-box">
            <div class="cal-wd">{{ todayWeekday }}</div>
            <div class="cal-today-num">{{ today.getDate() }}</div>
          </div>
          <div style="flex:1">
            <div class="cal-ym">{{ year }}年{{ month + 1 }}月</div>
            <div class="tiny muted">共 {{ list.length }} 条邀约 · 本月 {{ monthCount }} 条</div>
          </div>
          <div class="cal-nav">
            <button class="btn btn-outline btn-sm" @click="shift(-1)">‹ 上月</button>
            <button class="btn btn-outline btn-sm" @click="goToday">返回今天</button>
            <button class="btn btn-outline btn-sm" @click="shift(1)">下月 ›</button>
          </div>
        </div>

        <!-- 星期表头 -->
        <div class="cal-weekdays">
          <span v-for="w in weekLabels" :key="w">{{ w }}</span>
        </div>

        <!-- 日期格子 -->
        <div class="cal-grid">
          <div
            v-for="c in cells"
            :key="c.key"
            class="cal-cell"
            :class="{ out: !c.inMonth, today: c.isToday, sel: c.key === selected, has: c.items.length }"
            @click="selected = c.key"
          >
            <div class="cal-day-num">{{ c.day }}</div>
            <div v-if="c.items.length" class="cal-dots">
              <i v-for="(it, i) in c.items.slice(0, 3)" :key="i" :class="dotCls(it)"></i>
              <span v-if="c.items.length > 3" class="cal-more">+{{ c.items.length - 3 }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 选中日期的详情 -->
      <div class="single" style="margin-top:16px">
        <div class="row between">
          <div class="h3">{{ fmtSelected }}</div>
          <span class="tiny muted">{{ selectedItems.length }} 条邀约</span>
        </div>
        <div v-if="!selectedItems.length" class="empty" style="padding:26px 0">
          这一天没有邀约安排
        </div>
        <div v-else style="margin-top:10px">
          <div v-for="inv in selectedItems" :key="inv.id" class="cal-inv" @click="$router.push('/invite/' + inv.id)">
            <div class="row between">
              <div class="row" style="gap:10px;min-width:0">
                <span class="status" :class="statusCls(inv.status)">{{ inv.status }}</span>
                <div style="min-width:0">
                  <div style="font-size:14.5px;font-weight:600">{{ inv.title }}</div>
                  <div class="tiny">{{ inv.time.slice(11) }} · {{ inv.place }} · {{ inv.ownerName }} {{ inv.relation === 'mine' ? '(我发起)' : '(我参与)' }}</div>
                </div>
              </div>
              <span class="link">查看 ›</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import api from '../api';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';

const ui = useUi();
const loading = ref(true);
const list = ref([]);
const map = ref({});

const today = new Date();
const cursor = ref(new Date(today.getFullYear(), today.getMonth(), 1));
const selected = ref(fmtDate(today));
const weekLabels = ['一', '二', '三', '四', '五', '六', '日'];

const year = computed(() => cursor.value.getFullYear());
const month = computed(() => cursor.value.getMonth());

const cells = computed(() => {
  const first = new Date(year.value, month.value, 1);
  const offset = (first.getDay() + 6) % 7; // 周一为一周第一天
  const start = new Date(year.value, month.value, 1 - offset);
  const out = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = fmtDate(d);
    out.push({
      key,
      day: d.getDate(),
      inMonth: d.getMonth() === month.value,
      isToday: key === fmtDate(today),
      items: map.value[key] || []
    });
  }
  return out;
});

const monthCount = computed(() => {
  let n = 0;
  for (const c of cells.value) if (c.inMonth) n += c.items.length;
  return n;
});

const selectedItems = computed(() => map.value[selected.value] || []);
const fmtSelected = computed(() => {
  if (!selected.value) return '';
  const [y, m, d] = selected.value.split('-');
  return `${y}年${parseInt(m)}月${parseInt(d)}日`;
});
const todayWeekday = computed(() => '周' + '日一二三四五六'[today.getDay()]);

function fmtDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shift(n) {
  cursor.value = new Date(year.value, month.value + n, 1);
}

function goToday() {
  cursor.value = new Date(today.getFullYear(), today.getMonth(), 1);
  selected.value = fmtDate(today);
}

function dotCls(inv) {
  if (inv.relation === 'mine') return 'mine';
  if (inv.status === '已完成') return 'done';
  return 'join';
}

async function load() {
  loading.value = true;
  try {
    const data = await api.get('/invites/calendar');
    list.value = data.list || [];
    const m = {};
    for (const inv of list.value) {
      const key = String(inv.time).slice(0, 10);
      (m[key] = m[key] || []).push(inv);
    }
    map.value = m;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>
