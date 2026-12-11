/// <reference types="vite/client" />

/** 构建时注入（见 vite.config.ts）：当前部署对应的提交与构建时间 */
declare const __BUILD_INFO__: {
  sha: string
  commitTime: string
  buildTime: string
}
