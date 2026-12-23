import { mount } from 'svelte';
import App from './App.svelte';
import './styles/global.css';
import './styles/components.css';

mount(App, { target: document.getElementById('app') });
