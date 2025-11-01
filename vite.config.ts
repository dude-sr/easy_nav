import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';

export default defineConfig(({ mode }) => {
  const copyManifestPlugin: Plugin = {
    name: 'copy-manifest',
    closeBundle() {
      // Ensure dist directory exists
      const distDir = resolve(__dirname, 'dist');
      if (!existsSync(distDir)) {
        mkdirSync(distDir, { recursive: true });
      }
      
      // Copy manifest.json to dist
      copyFileSync(
        resolve(__dirname, 'manifest.json'),
        resolve(__dirname, 'dist', 'manifest.json')
      );
      
      // Copy popup.html to dist and fix script reference
      const popupHtml = resolve(__dirname, 'src/popup/popup.html');
      const popupHtmlDest = resolve(__dirname, 'dist/popup/popup.html');
      if (existsSync(popupHtml)) {
        mkdirSync(resolve(__dirname, 'dist/popup'), { recursive: true });
        // Read HTML, replace .ts with .js in script src, and write
        let htmlContent = readFileSync(popupHtml, 'utf-8');
        htmlContent = htmlContent.replace(/popup\.ts/g, 'popup.js');
        writeFileSync(popupHtmlDest, htmlContent, 'utf-8');
      }
      
      // Copy CSS file to content directory
      const contentCss = resolve(__dirname, 'src/styles/content.css');
      const contentCssDest = resolve(__dirname, 'dist/content/content.css');
      if (existsSync(contentCss)) {
        mkdirSync(resolve(__dirname, 'dist/content'), { recursive: true });
        copyFileSync(contentCss, contentCssDest);
      }
      
      // Copy icons if they exist
      const iconsDir = resolve(__dirname, 'public/icons');
      const iconsDestDir = resolve(__dirname, 'dist/icons');
      if (existsSync(iconsDir)) {
        mkdirSync(iconsDestDir, { recursive: true });
        // Copy icon files
        ['icon16.png', 'icon48.png', 'icon128.png'].forEach((icon) => {
          const iconPath = resolve(iconsDir, icon);
          if (existsSync(iconPath)) {
            copyFileSync(iconPath, resolve(iconsDestDir, icon));
          }
        });
      }
    },
  };

  return {
    plugins: [
      vue(),
      copyManifestPlugin,
    ],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          background: resolve(__dirname, 'src/background/service-worker.ts'),
          content: resolve(__dirname, 'src/content/content.ts'),
          popup: resolve(__dirname, 'src/popup/popup.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) => {
            // Custom naming for background service worker
            if (chunkInfo.name === 'background') {
              return 'background/service-worker.js';
            }
            return '[name]/[name].js';
          },
          chunkFileNames: 'chunks/[name]-[hash].js',
          assetFileNames: (assetInfo) => {
            // Keep CSS in the same directory as the JS file
            if (assetInfo.name && assetInfo.name.endsWith('.css')) {
              return '[name]/[name].[ext]';
            }
            return 'assets/[name].[ext]';
          },
        },
      },
      target: 'es2020',
      minify: mode === 'production' ? 'esbuild' : false,
    },
  };
});

