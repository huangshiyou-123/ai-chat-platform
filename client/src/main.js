import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import App from './App.vue';
import router from './router/index.js';
import './style.css';

const app = createApp(App);

// Register all Element Plus icons
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(createPinia());
app.use(router);
app.use(ElementPlus);

// Simple statistic card component
app.component('ElStatisticCard', {
  props: { title: String, value: [String, Number] },
  template: `
    <div style="background:#fff;padding:20px;border-radius:8px;text-align:center">
      <div style="font-size:14px;color:#909399;margin-bottom:8px">{{ title }}</div>
      <div style="font-size:28px;font-weight:bold;color:#303133">{{ value || '--' }}</div>
    </div>
  `,
});

app.mount('#app');
