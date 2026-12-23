/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.SINGLE_FILE === 'true';

/**
 * Removes PWA manifest link tags from the standalone single-file HTML bundle
 * so opening dist-single/vr09-studio.html via file:// makes zero external requests.
 */
function stripPwaManifestForSingleFile(): Plugin {
  return {
    name: 'strip-pwa-manifest-for-singlefile',
    transformIndexHtml(html) {
      return html.replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
    },
  };
}

export default defineConfig({
  base: isSingleFile ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    ...(isSingleFile ? [viteSingleFile(), stripPwaManifestForSingleFile()] : []),
  ],
  define: {
    __SINGLE_FILE__: JSON.stringify(isSingleFile),
  },
  build: {
    outDir: isSingleFile ? 'dist-single' : 'dist',
    emptyOutDir: true,
    copyPublicDir: !isSingleFile,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
