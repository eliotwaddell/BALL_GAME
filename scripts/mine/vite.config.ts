// Dev server for the offline miners: no file watching, so editing the app can't reload a running job.
import { defineConfig, mergeConfig } from 'vite';
import base from '../../vite.config';

export default mergeConfig(base, defineConfig({ server: { port: 5175, strictPort: true, hmr: false, watch: null } }));
