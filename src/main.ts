import {captureCloudLogin,restoreCloudLogin} from './cloudAccount';
import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
captureCloudLogin();
void restoreCloudLogin();
window.addEventListener('online',restoreCloudLogin);
createApp(App).mount('#app');
