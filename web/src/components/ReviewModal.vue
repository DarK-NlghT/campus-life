<template>
  <div class="modal-mask" @click.self="$emit('close')">
    <div class="modal">
      <h3>活动结束 · 匿名评价</h3>
      <p class="mp">三项评分均为必填，匿名保存；对方只看总分，看不到明细。</p>

      <div class="field" style="margin-top:14px">
        <label>评价对象</label>
        <select v-model.number="revieweeId">
          <option :value="0" disabled>请选择本次活动的搭子</option>
          <option v-for="t in targets" :key="t.id" :value="t.id" :disabled="t.reviewed">
            {{ t.name }}{{ t.reviewed ? '（已评价）' : '' }}
          </option>
        </select>
      </div>

      <div class="kv"><span class="k">守时</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= punctual ? '#B26A00' : '#DCE3EC' }" @click="punctual = i">★</span></span></div>
      <div class="kv"><span class="k">相处体验</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= feeling ? '#B26A00' : '#DCE3EC' }" @click="feeling = i">★</span></span></div>
      <div class="kv"><span class="k">履约完成</span><span class="v"><span v-for="i in 5" :key="i" style="font-size:20px;cursor:pointer" :style="{ color: i <= promise ? '#B26A00' : '#DCE3EC' }" @click="promise = i">★</span></span></div>

      <div class="field" style="margin-top:12px">
        <label>文字评价（仅自己可见）</label>
        <textarea v-model.trim="note" placeholder="记录本次活动的真实感受"></textarea>
      </div>
      <div class="form-error" v-if="error">{{ error }}</div>
      <div class="modal-actions">
        <button class="btn btn-outline" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" :disabled="submitting" @click="submit">提交评价</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import api from '../api';
import { useUi } from '../stores/ui';

const props = defineProps({ inviteId: { type: Number, required: true } });
const emit = defineEmits(['close', 'done']);
const ui = useUi();

const targets = ref([]);
const revieweeId = ref(0);
const punctual = ref(0);
const feeling = ref(0);
const promise = ref(0);
const note = ref('');
const error = ref('');
const submitting = ref(false);

onMounted(async () => {
  try {
    targets.value = await api.get('/reviews/targets/' + props.inviteId);
    const first = targets.value.find(t => !t.reviewed);
    if (first) revieweeId.value = first.id;
  } catch (e) {
    error.value = e.message;
  }
});

async function submit() {
  error.value = '';
  if (!revieweeId.value) { error.value = '请选择评价对象'; return; }
  if (!punctual.value || !feeling.value || !promise.value) { error.value = '三项评分均为必填'; return; }
  submitting.value = true;
  try {
    await api.post('/reviews', {
      inviteId: props.inviteId,
      revieweeId: revieweeId.value,
      punctual: punctual.value,
      feeling: feeling.value,
      promise: promise.value,
      note: note.value
    });
    ui.toast('评价已提交，可在「我发出的」中修改并生效');
    emit('done');
    emit('close');
  } catch (e) {
    error.value = e.message;
  } finally {
    submitting.value = false;
  }
}
</script>
