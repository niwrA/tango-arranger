import {startOfflineLaunch} from './offlineLaunch';
import {captureCloudLogin} from './cloudAccount';
import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
captureCloudLogin();
createApp(App).mount('#app');
startOfflineLaunch();
