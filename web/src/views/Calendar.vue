<template>
  <main class="wrap">
    <div class="page-head">
      <div class="pt">邀约日历</div>
      <div class="ps">按日期查看我所有的邀约安排，点击日期可展开详情</div>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <div v-else-if="!byDate.length" class="single"><div class="empty">你还没有任何邀约，去广场逛逛吧</div></div>

    <template v-else>
      <div v-for="group in byDate" :key="group.date" class="single cal-day" :class="{ open: openDate === group.date }">
        <div class="row between cal-head" @click="toggle(group.date)">
          <div class="row" style="gap:14px">
            <div class="cal-num">{{ dayNum(group.date) }}</div>
            <div>
              <div class="cal-date">{{ fmt(group.date) }}</div>
              <div class="tiny">{{ weekday(group.date) }} · {{ group.items.length }} 条邀约</div>
            </div>
          </div>
          <span class="cal-arrow">{{ openDate === group.date ? '▲' : '▼' }}</span>
        </div>
        <div v-if="openDate === group.date" class="cal-body">
          <div v-for="inv in group.items" :key="inv.id" class="cal-inv" @click="$router.push('/invite/' + inv.id)">
            <div class="row between">
              <div class="row" style="gap:10px">
                <span class="status" :class="statusCls(inv.status)">{{ inv.status }}</span>
                <div>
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
const byDate = ref([]);
const openDate = ref('');

async function load() {
  loading.value = true;
  try {
    const data = await api.get('/invites/calendar');
    list.value = data.list;
    byDate.value = data.byDate;
    if (byDate.value.length) openDate.value = byDate.value[0].date;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

function toggle(d) {
  openDate.value = openDate.value === d ? '' : d;
}

function fmt(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${y}年${parseInt(m)}月${parseInt(day)}日`;
}

function dayNum(d) {
  return parseInt(d.split('-')[2]);
}

function weekday(d) {
  if (!d) return '';
  const w = new Date(d).getDay();
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][w];
}

onMounted(load);
</script>
