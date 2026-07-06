<template>
  <UApp>
    <router-view />
  </UApp>
</template>

<script setup lang="ts">
import { useColorMode } from '@vueuse/core';

// 关闭了 Nuxt UI 内置 color-mode 插件后，这里统一管理主题。
// - selector/attribute：在 <html> 上切换 class
// - modes：在 <html> 上明确切换 light / dark class
// - initialValue：首次访问默认深色
// - storageKey：持久化到 localStorage，key 与侧边栏切换器一致
useColorMode({
  selector: 'html',
  attribute: 'class',
  modes: { dark: 'dark', light: 'light' },
  initialValue: 'dark',
  storageKey: 'portraitbase-color-scheme'
});
</script>
