import { defineConfig } from 'electron-vite';
import vue from '@vitejs/plugin-vue';
import ui from '@nuxt/ui/vite';

export default defineConfig({
  main: {
    build: {
      outDir: 'dist/main',
      rollupOptions: {
        input: 'src/main/index.ts'
      }
    }
  },
  preload: {
    build: {
      outDir: 'dist/preload',
      rollupOptions: {
        input: 'src/preload/index.ts',
        output: {
          // 强制输出为 CommonJS（.cjs），避免 ESM preload 在 Electron 中静默失败
          // 导致 contextBridge 不执行、window.portraitbase 整体 undefined
          format: 'cjs',
          entryFileNames: 'index.cjs'
        }
      }
    }
  },
  renderer: {
    plugins: [
      vue(),
      ui({
        // 关闭 Nuxt UI 内置的 color-mode 插件（基于 useDark），
        // 改由 App.vue 中的 useColorMode 统一管理，避免两套状态争抢 html class。
        colorMode: false
      })
    ]
  }
});
