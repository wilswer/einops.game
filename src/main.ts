import { mount } from 'svelte';
import '@fontsource-variable/fredoka';
import './app.css';
import App from './App.svelte';
import { keepTapsAfterTouchDrags } from './ui/dnd';

keepTapsAfterTouchDrags(window);

const app = mount(App, {
  target: document.getElementById('app')!,
});

export default app;
