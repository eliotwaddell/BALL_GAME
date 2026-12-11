import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { applyTheme } from './store';
import { registerServiceWorker, warmOfflineCache } from './pwa';

applyTheme();
registerServiceWorker();
warmOfflineCache();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
