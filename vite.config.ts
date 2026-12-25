import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { transform as lightningTransform } from 'lightningcss'

/**
 * Safari 14~16.3 全版本 CSS 兼容降级插件：
 * - 将 Tailwind v4 生成的 oklch() 自动降级为标准 sRGB Hex/RGB
 * - 剥离 linear-gradient / radial-gradient 中的 `in oklab` / `in oklch` 插值空间，防止旧版 Safari 丢弃整条背景渐变导致头像/进度条变透明
 * - 自动补齐 -webkit-backdrop-filter 等 Safari 前缀
 */
function safariCssCompatPlugin(): Plugin {
  return {
    name: 'safari-css-compat',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== 'asset' || !item.fileName.endsWith('.css')) continue
        const raw = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8')
        // 精准剥离渐变方向后的 `in oklab` / `in oklch`（不动 color-mix 内部的色彩空间）
        const stripGradientSpace = (css: string) =>
          css.replace(
            /((?:to\s+(?:top|bottom|left|right)(?:\s+(?:top|bottom|left|right))?|-?\d+(?:\.\d+)?(?:deg|rad|turn)))\s+in\s+(?:oklab|oklch)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/gi,
            '$1'
          )
        const cleaned = stripGradientSpace(raw)
        try {
          const res = lightningTransform({
            filename: item.fileName,
            code: Buffer.from(cleaned, 'utf8'),
            minify: true,
            targets: {
              safari: (14 << 16) | (1 << 8),
              chrome: 90 << 16
            }
          })
          item.source = stripGradientSpace(Buffer.from(res.code).toString('utf8'))
        } catch {
          item.source = cleaned
        }
      }
    }
  }
}

/**
 * 后端地址：默认本机 5001。
 * 临时指向备用端口时：
 *   PowerShell: $env:VITE_PROXY_TARGET="http://localhost:5099"; npm run dev
 */
const apiTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:5001'

export default defineConfig({
  plugins: [vue(), tailwindcss(), safariCssCompatPlugin()],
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
      },
      '/uploads': {
        target: apiTarget,
        changeOrigin: true
      }
    }
  }
})
