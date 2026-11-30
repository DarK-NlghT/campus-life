<template>
  <main class="wrap">
    <div class="back" @click="$router.push('/product/' + route.params.id)">← 返回商品详情</div>
    <div class="page-head" style="margin-top:6px">
      <div class="pt">留言咨询</div>
      <div class="ps" v-if="product">{{ product.title }} · 共 {{ list.length }} 条</div>
    </div>

    <div v-if="loading" class="single"><div class="empty">加载中…</div></div>
    <template v-else>
      <div v-if="!list.length" class="single"><div class="empty">还没有留言，来问第一个问题</div></div>
      <div v-for="q in list" :key="q.id" class="single" style="margin-bottom:12px;padding:22px 24px">
        <div class="row between">
          <span class="tiny">{{ q.mine ? q.sid + '（我）' : q.sid }}</span>
          <span class="tiny">{{ q.createdAt }}</span>
        </div>
        <template v-if="editing === q.id">
          <div class="field" style="margin-top:10px">
            <textarea v-model.trim="editText"></textarea>
            <div class="row" style="justify-content:flex-end;gap:8px">
              <button class="btn btn-outline btn-sm" @click="editing = 0">取消</button>
              <button class="btn btn-primary btn-sm" @click="saveEdit(q)">保存</button>
            </div>
          </div>
        </template>
        <template v-else>
          <div class="notice" style="margin-top:12px;background:#F7FAFD;color:var(--ink)">{{ q.content }}</div>
        </template>
        <div v-if="q.reply" class="notice warn" style="margin-top:10px"><b>卖家回复：</b>{{ q.reply }}</div>
        <div v-else class="tiny" style="margin-top:10px">等待卖家回复</div>

        <div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px" v-if="q.mine">
          <button class="btn btn-outline btn-sm" @click="startEdit(q)">修改</button>
          <button class="btn btn-danger btn-sm" @click="del(q)">删除</button>
        </div>
        <div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px" v-if="product.isMine">
          <input v-model.trim="replyText[q.id]" placeholder="回复这条留言" style="flex:1;padding:8px 12px;border:1px solid var(--line);border-radius:10px;outline:none">
          <button class="btn btn-primary btn-sm" @click="reply(q)">回复</button>
        </div>
      </div>

      <div class="single tight" style="margin-top:16px">
        <div v-if="product.status !== '在售'" class="empty">该商品已不在售，暂无法发起咨询。</div>
        <div v-else-if="product.isMine" class="empty">这是你自己发布的商品，可以在上方直接回复买家留言。</div>
        <div v-else class="field">
          <label>发表新留言</label>
          <textarea v-model.trim="newText" placeholder="询问成色、配件或自提时间，不超过 200 字"></textarea>
          <div class="row" style="justify-content:flex-end;margin-top:12px">
            <button class="btn btn-primary btn-sm" :disabled="asking" @click="ask">发表留言</button>
          </div>
        </div>
      </div>
    </template>
  </main>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import api from '../api';
import { useUi } from '../stores/ui';

const route = useRoute();
const ui = useUi();
const product = ref(null);
const list = ref([]);
const loading = ref(true);
const newText = ref('');
const asking = ref(false);
const editing = ref(0);
const editText = ref('');
const replyText = reactive({});

async function load() {
  loading.value = true;
  try {
    const data = await api.get('/products/' + route.params.id + '/questions');
    product.value = data.product;
    list.value = data.list;
  } catch (e) {
    ui.toast(e.message);
  } finally {
    loading.value = false;
  }
}

async function ask() {
  if (!newText.value) { ui.toast('请输入留言内容'); return; }
  asking.value = true;
  try {
    await api.post('/products/' + route.params.id + '/questions', { content: newText.value });
    newText.value = '';
    ui.toast('留言已发送，等待卖家回复');
    load();
  } catch (e) {
    ui.toast(e.message);
  } finally {
    asking.value = false;
  }
}

function startEdit(q) {
  editing.value = q.id;
  editText.value = q.content;
}

async function saveEdit(q) {
  try {
    await api.put('/products/questions/' + q.id, { content: editText.value });
    editing.value = 0;
    ui.toast('留言已更新');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function del(q) {
  if (!confirm('删除这条留言？')) return;
  try {
    await api.delete('/products/questions/' + q.id);
    ui.toast('留言已删除');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

async function reply(q) {
  const text = (replyText[q.id] || '').trim();
  if (!text) { ui.toast('请输入回复内容'); return; }
  try {
    await api.post('/products/questions/' + q.id + '/reply', { reply: text });
    replyText[q.id] = '';
    ui.toast('回复已发送');
    load();
  } catch (e) {
    ui.toast(e.message);
  }
}

onMounted(load);
</script>
