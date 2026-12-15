import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

/**
 * 后端地址：默认本机 5001。
 * 临时指向备用端口时：
 *   PowerShell: $env:VITE_PROXY_TARGET="http://localhost:5099"; npm run dev
 */
const apiTarget = process.env.VITE_PROXY_TARGET || 'https://api.grettway.com'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler'
      }
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'vue-router', 'pinia'],
          'query-table': ['@tanstack/vue-query', '@tanstack/vue-table'],
          'ui-vendor': ['reka-ui', 'lucide-vue-next', 'morphicons', 'lucide'],
          'echarts-vendor': ['echarts'],
          'signalr-vendor': ['@microsoft/signalr']
        }
      }
    }
  },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true
      },
      '/notificationHub': {
        target: apiTarget,
        ws: true,
        changeOrigin: true
      },
      '/hangfire': {
        target: apiTarget,
        changeOrigin: true
      }
    }
  }
})
