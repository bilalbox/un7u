import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { loadDisplay } from './lib/display.svelte';
import { loadProgress } from './lib/progress.svelte';
import { startPwa } from './lib/pwa.svelte';

await Promise.all([loadDisplay(), loadProgress()]);
mount(App, { target: document.getElementById('app')! });
void startPwa();
