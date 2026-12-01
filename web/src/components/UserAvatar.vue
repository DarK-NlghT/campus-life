<template>
  <img v-if="resolvedAvatar" class="avatar" :class="size" :src="resolvedAvatar" style="object-fit:cover">
  <span v-else class="avatar" :class="size" :style="{ background: color }">{{ initial }}</span>
</template>

<script setup>
import { computed } from 'vue';
import { useUserCache } from '../stores/userCache';

const props = defineProps({
  userId: { type: [Number, String], default: null },
  name: { type: String, default: '' },
  avatar: { type: String, default: '' },
  size: { type: String, default: '' }, // 'lg' | 'sm' | ''
  color: { type: String, default: 'linear-gradient(135deg,#2F91DA,#0067C5)' }
});

const cache = useUserCache();

// 优先用实时缓存中的最新头像/昵称，回退到组件传入的快照数据
const cached = computed(() => (props.userId != null ? cache.get(props.userId) : null));
const resolvedAvatar = computed(() => {
  const a = cached.value?.avatar;
  if (a !== undefined && a !== null && a !== '') return a;
  return props.avatar || '';
});
const resolvedName = computed(() => cached.value?.name || props.name || '');
const initial = computed(() => (resolvedName.value || '?').charAt(0));
</script>
