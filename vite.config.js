import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  server: {
    proxy: {
      '/appstock': { target: 'https://web.ifzq.gtimg.cn', changeOrigin: true }
    }
  }
})
