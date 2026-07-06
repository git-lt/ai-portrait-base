<template>
  <section class="placeholder">
    <div class="title">{{ title }}</div>
    <div class="sub">{{ description }}</div>
    <div class="dot">·</div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  description: string;
}>();
</script>

<style scoped>
.placeholder {
  min-height: calc(100vh - 152px);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: var(--color-text-primary);
  background: linear-gradient(180deg, rgba(25, 10, 39, 0.96), rgba(12, 6, 20, 0.98));
  border: 1px solid var(--color-border-default);
  border-radius: 18px;
}

.title {
  font-size: var(--font-size-lg);
  font-weight: 800;
}

.sub {
  margin-top: 6px;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.dot {
  margin-top: 18px;
  font-size: 24px;
  line-height: 1;
  color: var(--color-text-hint);
}
</style>
