import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    publicDir: false as const,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-src-assets-to-dist-public',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distPublicDir = path.resolve(__dirname, 'dist-public');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const outAssets = path.resolve(distPublicDir, 'src/assets');
          if (fs.existsSync(distPublicDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, outAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      outDir: 'dist-public',
      emptyOutDir: true,
      rollupOptions: {
        input: path.resolve(__dirname, 'index.public.html'),
      },
    },
  };
});
