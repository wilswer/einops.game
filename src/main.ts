import { mount } from 'svelte';
import '@fontsource-variable/fredoka';
import './app.css';
import App from './App.svelte';
import { startDebugLog } from './debugLog'; // TEMPORARY, not to be committed

startDebugLog();

const app = mount(App, {
  target: document.getElementById('app')!,
});

export default app;
