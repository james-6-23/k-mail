import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { execSync } from 'child_process'
import path from 'path'

function git(args: string) {
  try {
    return execSync(`git ${args}`, { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

/**
 * 构建信息：部署时打进前端，后台「关于系统」拿它和远程仓库的最新提交比较。
 * 优先读本地 git；没有 .git 时退回各 CI 提供的环境变量（GitHub Actions、Cloudflare Workers Builds / Pages）。
 */
function buildInfo() {
  const sha =
    git('rev-parse HEAD') ||
    process.env.GITHUB_SHA ||
    process.env.WORKERS_CI_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    ''
  return {
    sha,
    commitTime: sha ? git(`show -s --format=%cI ${sha}`) : '',
    buildTime: new Date().toISOString(),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE')
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __BUILD_INFO__: JSON.stringify(buildInfo()),
    },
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
