<template>
  <div class="modal-mask" @click.self="$emit('close')">
    <div class="modal">
      <h3>举报违规内容</h3>
      <div class="kv" style="margin-top:10px">
        <span class="k">被举报对象</span><span class="v" style="max-width:68%">{{ targetTitle }}</span>
      </div>
      <div class="field" style="margin:14px 0">
        <label>举报原因</label>
        <select v-model="reason">
          <option v-for="r in reasons" :key="r">{{ r }}</option>
        </select>
      </div>
      <div class="field">
        <label>证据图片（必传，至少 1 张）</label>
        <div class="upload-box" @click="fileInput.click()">{{ uploading ? '上传中…' : '点击上传证据截图' }}</div>
        <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onFiles">
        <div class="img-grid" v-if="images.length">
          <div class="img-item" v-for="(img, i) in images" :key="img">
            <img :src="img" alt="证据">
            <span class="del" @click="images.splice(i, 1)">×</span>
          </div>
        </div>
      </div>
      <div class="field" style="margin-top:14px">
        <label>情况阐述（必填）</label>
        <textarea v-model.trim="description" placeholder="请描述问题经过、涉及内容与时间，便于后台核查"></textarea>
      </div>
      <div class="form-error" v-if="error">{{ error }}</div>
      <div class="modal-actions">
        <button class="btn btn-outline" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" :disabled="submitting" @click="submit">提交举报</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import api from '../api';
import { uploadImages } from '../upload';
import { useUi } from '../stores/ui';

const props = defineProps({
  targetType: { type: String, default: 'other' },
  targetId: { type: Number, default: 0 },
  targetTitle: { type: String, default: '' }
});
const emit = defineEmits(['close']);
const ui = useUi();

const reasons = ['信息不实', '疑似广告导流', '价格与描述不符', '不文明言论', '骚扰或纠缠', '其他'];
const reason = ref(reasons[0]);
const description = ref('');
const images = ref([]);
const uploading = ref(false);
const submitting = ref(false);
const error = ref('');
const fileInput = ref(null);

async function onFiles(e) {
  const files = e.target.files;
  if (!files || !files.length) return;
  uploading.value = true;
  error.value = '';
  try {
    const paths = await uploadImages(files, 'report');
    images.value.push(...paths);
  } catch (err) {
    error.value = err.message;
  } finally {
    uploading.value = false;
    e.target.value = '';
  }
}

async function submit() {
  error.value = '';
  if (!images.value.length) { error.value = '请至少上传 1 张证据图片'; return; }
  if (!description.value) { error.value = '请填写情况阐述'; return; }
  submitting.value = true;
  try {
    await api.post('/reports', {
      targetType: props.targetType,
      targetId: props.targetId,
      targetTitle: props.targetTitle,
      reason: reason.value,
      description: description.value,
      images: images.value
    });
    ui.toast('举报已提交，后台核查后会通知你');
    emit('close');
  } catch (e) {
    error.value = e.message;
  } finally {
    submitting.value = false;
  }
}
</script>
