import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import { createPinia } from 'pinia';
import ui from '@nuxt/ui/vue-plugin';
import VueViewer from 'v-viewer';
import 'viewerjs/dist/viewer.css';
import './styles/main.css';

const app = createApp(App)
  .use(createPinia())
  .use(router)
  .use(ui)
  // 图片查看器插件（缩放/旋转/翻转/拖拽/全屏），默认深色主题
  .use(VueViewer, {
    defaultOptions: {
      zIndex: 9999,
      // 工具栏：缩放、旋转、翻转、重置、全屏（隐藏下载/播放等不相关项）
      toolbar: {
        zoomIn: true,
        zoomOut: true,
        oneToOne: true,
        reset: true,
        prev: false,
        play: false,
        next: false,
        rotateLeft: true,
        rotateRight: true,
        flipHorizontal: true,
        flipVertical: true
      },
      title: false,
      navbar: false
    }
  });
app.config.errorHandler = (err) => {
  console.error('renderer error', err);
};
app.mount('#app');
