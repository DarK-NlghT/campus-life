<template>
  <div class="pager" v-if="total > 0">
    <button class="pg-btn" :disabled="modelValue <= 0" @click="$emit('update:modelValue', modelValue - 1)">‹ 上一{{ label }}</button>
    <div class="pg-mid">
      <span class="pg-count">第 {{ modelValue + 1 }} / {{ total }} {{ label }}</span>
    </div>
    <button class="pg-btn" :disabled="modelValue >= total - 1" @click="$emit('update:modelValue', modelValue + 1)">下一{{ label }} ›</button>
  </div>
</template>

<script setup>
defineProps({
  modelValue: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  label: { type: String, default: '条' }
});
defineEmits(['update:modelValue']);
</script>
