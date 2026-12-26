import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@zamedu/types': path.resolve(__dirname, '../../packages/types/src/index.ts'),
      '@zamedu/utils': path.resolve(__dirname, '../../packages/utils/src/index.ts'),
      '@zamedu/validation': path.resolve(__dirname, '../../packages/validation/src/index.ts'),
      '@zamedu/api-client': path.resolve(__dirname, '../../packages/api-client/src/index.ts'),
      '@zamedu/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
