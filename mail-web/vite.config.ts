import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE')
  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: true,
      port: 3001,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      target: 'es2022',
      outDir: env.VITE_OUT_DIR || '../mail-worker/dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          // 后台「效果预览」内嵌的登录页
          loginPreview: path.resolve(__dirname, 'login-preview.html'),
        },
      },
    },
  }
})
