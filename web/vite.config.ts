// Cấu hình build PWA: web:build ra web/dist (file tĩnh)
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const repo = resolve(__dirname, '..')

export default defineConfig({
  root: __dirname,
  base: './',
  publicDir: resolve(__dirname, 'public'),
  envDir: __dirname,
  resolve: {
    alias: {
      '@core': resolve(repo, 'src/core'),
      '@shared': resolve(repo, 'src/shared'),
      // Nội dung và logic thuần của mode ISTQB, Code (dùng chung với desktop)
      '@modules': resolve(repo, 'src/modules'),
      // Nội dung tiếng Anh đóng gói sẵn (ngữ pháp, bài đọc, bài nghe, truyện, gói từ…)
      '@content': resolve(repo, 'src/content'),
      '@web': resolve(__dirname, 'src'),
    },
  },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
  },
  server: { host: true, port: 5180 },
  preview: { host: true, port: 5180 },
})
