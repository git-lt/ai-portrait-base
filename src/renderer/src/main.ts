import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import { createPinia } from 'pinia';
import ui from '@nuxt/ui/vue-plugin';
import './styles/main.css';

const app = createApp(App).use(createPinia()).use(router).use(ui);
app.config.errorHandler = (err) => {
  console.error('renderer error', err);
};
app.mount('#app');
