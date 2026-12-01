<template>
  <main class="wrap wide">
    <div class="admin-shell">
      <aside class="admin-side">
        <div class="side-title">管理员后台</div>
        <a v-for="m in menus" :key="m.key" :class="{ active: tab === m.key }" @click="goTab(m.key)">{{ m.label }}</a>
      </aside>
      <div class="admin-content">
        <template v-if="tab === 'dashboard'">
          <div class="page-head">
            <div class="pt">平台概览</div>
            <div class="ps">用户、邀约、商品与举报总体情况（实时数据库统计）</div>
          </div>
          <div class="single">
            <div class="stats" style="grid-template-columns:repeat(4,1fr)">
              <div class="stat"><div class="n">{{ stats.users }}</div><div class="l">平台总用户（人）</div></div>
              <div class="stat"><div class="n">{{ stats.invites }}</div><div class="l">进行中邀约（条）</div></div>
              <div class="stat"><div class="n">{{ stats.products }}</div><div class="l">在售商品（件）</div></div>
              <div class="stat"><div class="n">{{ stats.groups }}</div><div class="l">搭子群聊（个）</div></div>
            </div>
            <div class="divider"></div>
            <div class="kv"><span class="k">待处理举报</span><span class="v">{{ stats.pendingReports }} 条 <span class="link" @click="goTab('reports')">去处理 →</span></span></div>
            <div class="kv"><span class="k">待处理申诉</span><span class="v">{{ stats.pendingAppeals }} 条 <span class="link" @click="goTab('appeals')">去处理 →</span></span></div>
            <div class="kv"><span class="k">启用中的敏感词</span><span class="v">{{ stats.words }} 个 <span class="link" @click="goTab('words')">去维护 →</span></span></div>
            <div class="kv"><span class="k">今日新增用户</span><span class="v">{{ stats.todayUsers }} 人</span></div>
          </div>
        </template>

        <template v-else-if="tab === 'users'">
          <div class="page-head"><div class="pt">用户管理</div><div class="ps">查看账号资料，维护账号状态</div></div>
          <div class="filters">
            <input v-model.trim="userKw" placeholder="学号 / 姓名 / 学院" style="flex:1;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none" @keydown.enter="loadUsers">
            <button class="btn btn-primary btn-sm" @click="loadUsers">查询</button>
          </div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th>学号</th><th>姓名</th><th>学院</th><th>角色</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="u in users" :key="u.id">
                    <td>{{ u.account }}</td>
                    <td>{{ u.name }}</td>
                    <td>{{ u.college }}</td>
                    <td>{{ u.role === 'admin' ? '管理员' : '学生' }}</td>
                    <td>
                      <span class="status" :class="statusCls(u.status)">{{ u.status }}</span>
                      <div class="tiny muted" v-if="u.status === '临时禁用' && u.ban_until">解封至 {{ fmtTime(u.ban_until) }}</div>
                    </td>
                    <td class="row" style="gap:6px">
                      <button v-if="u.role !== 'admin' && u.status !== '正常'" class="btn btn-ghost btn-sm" @click="setUserStatus(u, '正常')">恢复</button>
                      <button v-if="u.role !== 'admin' && u.status === '正常'" class="btn btn-outline btn-sm" @click="openBan(u)">临时禁用</button>
                      <button v-if="u.role !== 'admin' && u.status !== '永久封号'" class="btn btn-danger btn-sm" @click="setUserStatus(u, '永久封号')">封号</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'invites'">
          <div class="page-head"><div class="pt">活动管理</div><div class="ps">审核邀约活动，维护发布状态</div></div>
          <div class="filters">
            <input v-model.trim="inviteKw" placeholder="发布人 / 活动标题" style="flex:1;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none" @keydown.enter="loadInvites">
            <button class="btn btn-primary btn-sm" @click="loadInvites">查询</button>
          </div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th>ID</th><th>发布人</th><th>标题</th><th>类型</th><th>时间</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="i in adminInvites" :key="i.id">
                    <td>{{ i.id }}</td>
                    <td>{{ i.owner_name }}</td>
                    <td>{{ i.title }}</td>
                    <td>{{ i.type }}</td>
                    <td>{{ i.start_time }}</td>
                    <td><span class="status" :class="statusCls(i.status)">{{ i.status }}</span></td>
                    <td class="row" style="gap:6px">
                      <button v-if="i.status !== '已取消'" class="btn btn-danger btn-sm" @click="setInviteStatus(i, '已取消')">下架</button>
                      <button v-else class="btn btn-ghost btn-sm" @click="setInviteStatus(i, '招募中')">恢复</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'reports'">
          <div class="page-head"><div class="pt">举报与反馈管理</div><div class="ps">查看被举报内容、证据与阐述，逐条处置</div></div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th>ID</th><th>被举报对象</th><th>原因</th><th>举报人</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="r in reports" :key="r.id">
                    <td>{{ r.id }}</td>
                    <td>{{ r.target_title }}</td>
                    <td>{{ r.reason }}</td>
                    <td>{{ r.reporter_name }}</td>
                    <td><span class="status" :class="statusCls(r.status)">{{ r.status }}</span></td>
                    <td><button class="btn btn-ghost btn-sm" @click="openReport(r)">{{ r.status === '待处理' ? '处理' : '查看' }}</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'appeals'">
          <div class="page-head"><div class="pt">申诉处理</div><div class="ps">处理禁言、交易与账号异常申诉</div></div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th>ID</th><th>学号</th><th>姓名</th><th>申诉类型</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="a in appeals" :key="a.id">
                    <td>{{ a.id }}</td>
                    <td>{{ a.account }}</td>
                    <td>{{ a.name }}</td>
                    <td>{{ a.type }}</td>
                    <td><span class="status" :class="statusCls(a.status)">{{ a.status }}</span></td>
                    <td><button class="btn btn-ghost btn-sm" @click="openAppeal(a)">{{ a.status === '待处理' ? '处理' : '查看' }}</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'words'">
          <div class="page-head"><div class="pt">违禁词库</div><div class="ps">支持批量粘贴导入，发布邀约、商品、留言和聊天都会实时校验</div></div>
          <div class="single tight" style="margin-bottom:14px">
            <div class="h3" style="margin-bottom:10px">批量添加</div>
            <textarea v-model="batchText" placeholder="每行一个违禁词，也可以用逗号、空格分隔。例如：&#10;代刷选课&#10;刷单兼职,加微信&#10;校外交易" style="width:100%;min-height:96px;padding:11px 13px;border:1px solid var(--line);border-radius:12px;outline:none"></textarea>
            <div class="row" style="margin-top:10px;justify-content:flex-end;gap:8px">
              <select v-model="batchType" style="padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:#fff">
                <option>违规词</option><option>广告词</option>
              </select>
              <button class="btn btn-primary btn-sm" :disabled="batchAdding" @click="batchAdd">{{ batchAdding ? '导入中…' : '批量导入' }}</button>
            </div>
          </div>
          <div class="filters">
            <input v-model.trim="wordKw" placeholder="搜索敏感词" style="flex:1;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none" @keydown.enter="loadWords">
            <button class="btn btn-primary btn-sm" @click="loadWords">查询</button>
            <button class="btn btn-ghost btn-sm" @click="bulkWords('enable')">批量启用</button>
            <button class="btn btn-outline btn-sm" @click="bulkWords('disable')">批量禁用</button>
            <button class="btn btn-danger btn-sm" @click="bulkWords('delete')">批量删除</button>
          </div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th><input type="checkbox" :checked="allChecked" @change="toggleAll"></th><th>序号</th><th>敏感词</th><th>类型</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="w in words" :key="w.id">
                    <td><input type="checkbox" :value="w.id" v-model="checkedIds"></td>
                    <td>{{ 'SW' + String(w.id).padStart(4, '0') }}</td>
                    <td>{{ w.word }}</td>
                    <td>{{ w.type }}</td>
                    <td><span class="status" :class="w.status === '启用' ? 'done' : 'cancel'">{{ w.status }}</span></td>
                    <td class="row" style="gap:6px">
                      <button class="btn btn-ghost btn-sm" @click="toggleWord(w)">{{ w.status === '启用' ? '禁用' : '启用' }}</button>
                      <button class="btn btn-danger btn-sm" @click="deleteWord(w)">删除</button>
                    </td>
                  </tr>
                  <tr v-if="!words.length"><td colspan="6"><div class="empty">还没有敏感词，使用上方批量添加</div></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'cats'">
          <div class="page-head"><div class="pt">商品分类管理</div><div class="ps">新增或修改分类后，同步到用户发布商品页面</div></div>
          <div class="filters">
            <input v-model.trim="newCat" placeholder="新分类名称" style="flex:1;padding:9px 13px;border:1px solid var(--line);border-radius:999px;outline:none">
            <button class="btn btn-primary btn-sm" @click="addCat">新增分类</button>
          </div>
          <div class="single tight">
            <div class="table-card">
              <table>
                <thead><tr><th>编号</th><th>分类名称</th><th>排序</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="c in cats" :key="c.id">
                    <td>{{ 'FL' + String(c.id).padStart(3, '0') }}</td>
                    <td>{{ c.name }}</td>
                    <td>{{ c.sort }}</td>
                    <td><span class="status done">{{ c.status }}</span></td>
                    <td class="row" style="gap:6px">
                      <button class="btn btn-ghost btn-sm" @click="editCat(c)">编辑</button>
                      <button class="btn btn-danger btn-sm" @click="deleteCat(c)">删除</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </div>
    </div>

    <div v-if="reportDetail" class="modal-mask" @click.self="reportDetail = null">
      <div class="modal" style="max-width:600px">
        <h3>举报详情 · {{ reportDetail.id }}</h3>
        <div class="kv" style="margin-top:10px"><span class="k">被举报对象</span><span class="v" style="max-width:66%">{{ reportDetail.target_title }}</span></div>
        <div class="kv"><span class="k">举报原因</span><span class="v">{{ reportDetail.reason }}</span></div>
        <div class="kv"><span class="k">提交时间</span><span class="v">{{ reportDetail.created_at }}</span></div>
        <div style="margin-top:14px"><div class="tiny" style="margin-bottom:6px">举报阐述</div><div class="notice" style="background:#F7FAFD;color:var(--ink)">{{ reportDetail.description }}</div></div>
        <div style="margin-top:12px">
          <div class="tiny" style="margin-bottom:6px">证据图片（{{ reportDetail.images.length }}）· 点击可放大</div>
          <div class="img-grid">
            <div class="img-item evidence-img" v-for="(img, i) in reportDetail.images" :key="i" @click="openPreview(i)">
              <template v-if="!brokenImgs.has(i)">
                <img :src="img" alt="证据" @error="onImgError(i)">
                <span class="zoom-hint">🔍</span>
              </template>
              <div v-else class="broken-hint">图片已损坏</div>
            </div>
          </div>
        </div>
        <div class="field" style="margin-top:14px" v-if="reportDetail.status === '待处理'">
          <label>处理意见（必填）</label>
          <textarea v-model.trim="reportOpinion" placeholder="同意 / 不同意举报的核查理由"></textarea>
        </div>
        <div v-else class="notice" style="margin-top:14px">处理结论：{{ reportDetail.status }} · {{ reportDetail.opinion }}</div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="reportDetail = null">关闭</button>
          <template v-if="reportDetail.status === '待处理'">
            <button class="btn btn-outline" @click="resolveReport('已驳回')">不同意举报</button>
            <button class="btn btn-primary" @click="resolveReport('已同意')">同意举报</button>
          </template>
        </div>
      </div>
    </div>

    <div v-if="appealDetail" class="modal-mask" @click.self="appealDetail = null">
      <div class="modal">
        <h3>处理申诉 · {{ appealDetail.id }}</h3>
        <div class="kv" style="margin-top:10px"><span class="k">申请人</span><span class="v">{{ appealDetail.name }}（{{ appealDetail.account }}）</span></div>
        <div class="kv"><span class="k">申诉类型</span><span class="v">{{ appealDetail.type }}</span></div>
        <div class="kv"><span class="k">申诉原因</span><span class="v" style="max-width:66%">{{ appealDetail.reason }}</span></div>
        <div class="field" style="margin-top:14px" v-if="appealDetail.status === '待处理'">
          <label>处理意见（必填）</label>
          <textarea v-model.trim="appealOpinion"></textarea>
        </div>
        <div v-else class="notice" style="margin-top:14px">处理结论：{{ appealDetail.status }} · {{ appealDetail.opinion }}</div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="appealDetail = null">关闭</button>
          <template v-if="appealDetail.status === '待处理'">
            <button class="btn btn-outline" @click="resolveAppeal('已驳回')">不同意</button>
            <button class="btn btn-primary" @click="resolveAppeal('已同意')">同意申诉</button>
          </template>
        </div>
      </div>
    </div>

    <div v-if="banTarget" class="modal-mask" @click.self="banTarget = null">
      <div class="modal">
        <h3>临时禁用 · {{ banTarget.name }}（{{ banTarget.account }}）</h3>
        <div class="field" style="margin-top:12px">
          <label>封禁时长（到期自动解封）</label>
          <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
            <button v-for="d in [1, 3, 7, 30]" :key="d" class="btn btn-sm"
              :class="!banCustom && banDays === d ? 'btn-primary' : 'btn-outline'"
              @click="banCustom = false; banDays = d">{{ d }} 天</button>
            <button class="btn btn-sm" :class="banCustom ? 'btn-primary' : 'btn-outline'" @click="banCustom = true">自定义</button>
            <input v-if="banCustom" v-model.number="banCustomDays" type="number" min="1" max="365"
              style="width:96px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;outline:none">
          </div>
        </div>
        <div class="field" style="margin-top:10px">
          <label>封禁原因（必填，让用户明白违规原因）</label>
          <textarea v-model.trim="banReason" placeholder="例如：发布违规信息、多次被举报等" maxlength="200"></textarea>
        </div>
        <div class="field" style="margin-top:10px">
          <label>证据图片（选填，最多 5 张）</label>
          <div style="margin-top:6px">
            <input type="file" accept="image/*" multiple style="display:none" id="ban-evidence" @change="onBanEvidence">
            <div class="img-grid" v-if="banEvidence.length">
              <div class="img-item" v-for="(img, i) in banEvidence" :key="i">
                <img :src="img" alt="证据" @click="openBanEvidencePreview(i)">
                <span class="del" @click="banEvidence.splice(i,1)">×</span>
              </div>
              <label class="img-item add" for="ban-evidence" v-if="banEvidence.length < 5">+</label>
            </div>
            <label class="btn btn-sm btn-outline" for="ban-evidence" v-else>选择图片</label>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="banTarget = null">取消</button>
          <button class="btn btn-primary" :disabled="banSaving" @click="confirmBan">{{ banSaving ? '处理中…' : '确认禁用' }}</button>
        </div>
      </div>
    </div>
    <div v-if="previewImages.length" class="preview-mask" @click.self="closePreview">
      <div class="preview-close" @click.stop="closePreview">×</div>
      <div class="preview-nav preview-prev" v-if="previewImages.length > 1" @click.stop="prevImg">‹</div>
      <img class="preview-img" :src="previewImages[previewIndex]" alt="预览" @click.stop>
      <div class="preview-nav preview-next" v-if="previewImages.length > 1" @click.stop="nextImg">›</div>
      <div class="preview-counter" v-if="previewImages.length > 1">{{ previewIndex + 1 }} / {{ previewImages.length }}</div>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';
import { compressImage } from '../upload.js';
import { statusCls } from '../utils';
import { useUi } from '../stores/ui';

const route = useRoute();
const router = useRouter();
const ui = useUi();

const menus = [
  { key: 'dashboard', label: '概览统计' },
  { key: 'users', label: '用户管理' },
  { key: 'invites', label: '活动管理' },
  { key: 'reports', label: '举报反馈' },
  { key: 'appeals', label: '申诉处理' },
  { key: 'words', label: '违禁词库' },
  { key: 'cats', label: '商品分类' }
];
const tab = ref(route.params.tab || 'dashboard');
const stats = ref({});
const users = ref([]);
const userKw = ref('');
const adminInvites = ref([]);
const inviteKw = ref('');
const reports = ref([]);
const appeals = ref([]);
const words = ref([]);
const wordKw = ref('');
const checkedIds = ref([]);
const batchText = ref('');
const batchType = ref('违规词');
const batchAdding = ref(false);
const cats = ref([]);
const newCat = ref('');
const reportDetail = ref(null);
const reportOpinion = ref('');
const appealDetail = ref(null);
const appealOpinion = ref('');
const banTarget = ref(null);
const banDays = ref(3);
const banCustom = ref(false);
const banCustomDays = ref(7);
const banReason = ref('');
const banEvidence = ref([]);
const banSaving = ref(false);
const previewImages = ref([]);
const previewIndex = ref(0);
const brokenImgs = ref(new Set());

function fmtTime(t) {
  return String(t || '').replace('T', ' ').slice(0, 16);
}

const allChecked = computed(() => words.value.length > 0 && checkedIds.value.length === words.value.length);

function goTab(k) {
  router.push('/admin/' + k);
}

async function loadStats() {
  stats.value = await api.get('/admin/stats');
}
async function loadUsers() {
  users.value = await api.get('/admin/users?kw=' + encodeURIComponent(userKw.value));
}
async function loadInvites() {
  adminInvites.value = await api.get('/admin/invites?kw=' + encodeURIComponent(inviteKw.value));
}
async function loadReports() {
  reports.value = await api.get('/admin/reports');
}
async function loadAppeals() {
  appeals.value = await api.get('/admin/appeals');
}
async function loadWords() {
  words.value = await api.get('/admin/sensitive-words?kw=' + encodeURIComponent(wordKw.value));
  checkedIds.value = [];
}
async function loadCats() {
  cats.value = await api.get('/admin/categories');
}

async function loadTab() {
  try {
    if (tab.value === 'dashboard') await loadStats();
    else if (tab.value === 'users') await loadUsers();
    else if (tab.value === 'invites') await loadInvites();
    else if (tab.value === 'reports') await loadReports();
    else if (tab.value === 'appeals') await loadAppeals();
    else if (tab.value === 'words') await loadWords();
    else if (tab.value === 'cats') await loadCats();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function setUserStatus(u, status) {
  if (status === '永久封号' && !confirm('确定永久封禁该账号？解封需由管理员手动恢复。')) return;
  try {
    await api.put('/admin/users/' + u.id + '/status', { status });
    ui.toast('账号状态已更新为：' + status);
    loadUsers();
  } catch (e) {
    ui.toast(e.message);
  }
}

function openBan(u) {
  banTarget.value = u;
  banDays.value = 3;
  banCustom.value = false;
  banCustomDays.value = 7;
  banReason.value = '';
  banEvidence.value = [];
}

async function onBanEvidence(e) {
  const files = Array.from(e.target.files || []).slice(0, 5 - banEvidence.value.length);
  e.target.value = '';
  if (!files.length) return;
  for (const f of files) {
    try { banEvidence.value.push(await compressImage(f, 960, 0.8)); } catch {}
  }
}

function openBanEvidencePreview(i) {
  previewImages.value = banEvidence.value;
  previewIndex.value = i;
}

async function confirmBan() {
  const days = banCustom.value ? Number(banCustomDays.value) : banDays.value;
  if (!days || days <= 0 || days > 365) { ui.toast('请输入 1-365 之间的天数'); return; }
  if (!banReason.value.trim()) { ui.toast('请填写封禁理由，让用户了解违规原因'); return; }
  banSaving.value = true;
  try {
    await api.put('/admin/users/' + banTarget.value.id + '/status',
      { status: '临时禁用', days, reason: banReason.value, evidence: banEvidence.value.slice(0, 5) });
    ui.toast('已临时禁用 ' + days + ' 天，到期将自动解封');
    banTarget.value = null;
    loadUsers();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    banSaving.value = false;
  }
}

async function setInviteStatus(i, status) {
  try {
    await api.put('/admin/invites/' + i.id + '/status', { status });
    ui.toast('邀约状态已更新为：' + status);
    loadInvites();
  } catch (e) {
    ui.toast(e.message);
  }
}

function openReport(r) {
  reportDetail.value = r;
  reportOpinion.value = r.opinion || '';
  brokenImgs.value = new Set();
}

function openPreview(i) {
  const imgs = reportDetail.value?.images || [];
  if (!imgs.length) return;
  if (brokenImgs.value.has(i)) { ui.toast('该图片已损坏，无法预览'); return; }
  previewImages.value = imgs;
  previewIndex.value = i;
}
function closePreview() { previewImages.value = []; previewIndex.value = 0; }
function prevImg() {
  const n = previewImages.value.length;
  previewIndex.value = (previewIndex.value - 1 + n) % n;
}
function nextImg() {
  const n = previewImages.value.length;
  previewIndex.value = (previewIndex.value + 1) % n;
}
function onImgError(i) { brokenImgs.value.add(i); }
function onPreviewKey(e) {
  if (!previewImages.value.length) return;
  if (e.key === 'Escape') closePreview();
  else if (e.key === 'ArrowLeft') prevImg();
  else if (e.key === 'ArrowRight') nextImg();
}

async function resolveReport(status) {
  if (!reportOpinion.value) { ui.toast('请先填写处理意见'); return; }
  try {
    await api.put('/admin/reports/' + reportDetail.value.id, { status, opinion: reportOpinion.value });
    reportDetail.value = null;
    ui.toast(status === '已同意' ? '已同意该举报' : '已驳回该举报');
    loadReports();
  } catch (e) {
    ui.toast(e.message);
  }
}

function openAppeal(a) {
  appealDetail.value = a;
  appealOpinion.value = a.opinion || '';
}

async function resolveAppeal(status) {
  if (!appealOpinion.value) { ui.toast('请先填写处理意见'); return; }
  try {
    await api.put('/admin/appeals/' + appealDetail.value.id, { status, opinion: appealOpinion.value });
    appealDetail.value = null;
    ui.toast(status === '已同意' ? '申诉已通过，账号已解封' : '申诉已驳回');
    loadAppeals();
    loadUsers();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function batchAdd() {
  if (!batchText.value.trim()) { ui.toast('请先粘贴要添加的违禁词'); return; }
  batchAdding.value = true;
  try {
    const r = await api.post('/admin/sensitive-words', { text: batchText.value, type: batchType.value });
    ui.toast(`批量导入完成：新增 ${r.added} 个，跳过重复 ${r.skipped} 个`);
    batchText.value = '';
    loadWords();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    batchAdding.value = false;
  }
}

function toggleAll(e) {
  checkedIds.value = e.target.checked ? words.value.map(w => w.id) : [];
}

async function toggleWord(w) {
  try {
    await api.put('/admin/sensitive-words/' + w.id, { status: w.status === '启用' ? '禁用' : '启用' });
    loadWords();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function deleteWord(w) {
  if (!confirm('删除敏感词「' + w.word + '」？')) return;
  try {
    await api.delete('/admin/sensitive-words/' + w.id);
    ui.toast('已删除');
    loadWords();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function bulkWords(action) {
  if (!checkedIds.value.length) { ui.toast('请先勾选敏感词'); return; }
  if (action === 'delete' && !confirm('删除选中的 ' + checkedIds.value.length + ' 个敏感词？')) return;
  try {
    await api.post('/admin/sensitive-words/bulk', { ids: checkedIds.value, action });
    ui.toast('批量操作已完成');
    loadWords();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function addCat() {
  if (!newCat.value) { ui.toast('请输入分类名称'); return; }
  try {
    await api.post('/admin/categories', { name: newCat.value, sort: cats.value.length + 1 });
    newCat.value = '';
    ui.toast('分类已新增');
    loadCats();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function editCat(c) {
  const name = prompt('修改分类名称', c.name);
  if (!name) return;
  try {
    await api.put('/admin/categories/' + c.id, { name });
    ui.toast('分类已更新');
    loadCats();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function deleteCat(c) {
  if (!confirm('删除分类「' + c.name + '」？已发布商品不受影响。')) return;
  try {
    await api.delete('/admin/categories/' + c.id);
    ui.toast('分类已删除');
    loadCats();
  } catch (e) {
    ui.toast(e.message);
  }
}

watch(() => route.params.tab, t => {
  tab.value = t || 'dashboard';
  loadTab();
});

onMounted(() => {
  loadTab();
  window.addEventListener('keydown', onPreviewKey);
});
onUnmounted(() => window.removeEventListener('keydown', onPreviewKey));
</script>
