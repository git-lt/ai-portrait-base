<template>
  <nav class="tool-nav" aria-label="创意工坊功能">
    <RouterLink v-for="item in items" :key="item.to" :to="item.to" class="tool-link" active-class="active">
      {{ item.label }}
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
const items = [
  { label: '人像生成', to: '/workshop' },
  { label: '风格提取', to: '/workshop/style-extraction' },
  { label: '提示词转换', to: '/workshop/prompt-conversion' },
  { label: '高清修复', to: '/workshop/photo-restoration' },
  { label: '发型设计', to: '/workshop/hairstyle' },
  { label: '表情包', to: '/workshop/emoji-pack' },
  { label: '头像设计', to: '/workshop/avatar' },
  { label: '换装', to: '/workshop/outfit-change' }
];
</script>

<style scoped>
.tool-nav {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-xs);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-bg-input);
}

.tool-link {
  min-height: 30px;
  display: inline-flex;
  align-items: center;
  padding: 0 var(--space-md);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  text-decoration: none;
}

.tool-link:hover {
  color: var(--color-text-primary);
}

.tool-link.active {
  background: var(--color-accent-primary);
  color: #fff;
}
</style>
