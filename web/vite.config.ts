import path from 'node:path';
import fs, { cpSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const imagesDir = path.resolve(__dirname, '../images');

function imageContentType(filePath: string): string {
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function serveImagesMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
): void {
  const urlPath = decodeURIComponent(req.url ?? '/').replace(/^\//, '');
  const filePath = path.join(imagesDir, urlPath);
  if (!filePath.startsWith(imagesDir) || !fs.existsSync(filePath)) {
    next();
    return;
  }
  res.setHeader('Content-Type', imageContentType(filePath));
  fs.createReadStream(filePath).pipe(res);
}

function serveParentImages(): Plugin {
  return {
    name: 'serve-parent-images',
    configureServer(server) {
      server.middlewares.use('/images', serveImagesMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/images', serveImagesMiddleware);
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist/images');
      cpSync(imagesDir, outDir, { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), serveParentImages()],
  resolve: {
    alias: {
      '@data': path.resolve(__dirname, '../data'),
      '@engine': path.resolve(__dirname, 'src/engine'),
      '@game': path.resolve(__dirname, 'src/game'),
      '@ui': path.resolve(__dirname, 'src/ui'),
    },
  },
  server: {
    fs: { allow: [path.resolve(__dirname, '..')] },
    proxy: {
      '/games': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html'],
      include: ['src/engine/**/*.ts', 'src/game/**/*.ts'],
    },
  },
});
