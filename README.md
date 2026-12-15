# GLT·TeacherHub 管理后台（Web v2.0 手账重构版）

基于 **Vue 3.5 + TypeScript 5 + Vite 5 + Tailwind CSS v4 + shadcn-vue 原语 + TanStack Vue Query/Table** 全新重构的课外教师排课与教学管理后台。

## 核心亮点

- **微信小程序同源手账设计体系**：奶油方格纸底（`#fbf6ea`）+ 深夜台灯暖炭黑（`#16130f`）双模式，支持 4 种纯 Token 纸张色温切换。
- **主页「书桌一角」互动 Canvas**：移植自小程序 `sk-ink-desk`，包含真实时间昼夜天色、双阵风翻书、窗帘与挂历摇曳，**拖拽/轻点台灯拉绳即可联动切换全站浅色/暗色模式**。
- **精准保留资产**：登录页左侧小人（`AnimatedCharacters` / `EyeBall` / `Pupil`）一字未动原样保留；密码输入框眼睛形变图标与顶栏右上角 3 个形变图标（调色板、明暗、铃铛）100% 保留。
- **现代化数据与实时架构**：TanStack Vue Query 统一缓存与去重 + SignalR 单点缓存失效桥接（零内存泄漏）+ 按账号隔离的 AI 对话存储。

## 开发与构建

```bash
npm install
npm run dev        # 默认 http://localhost:5174，代理 /api 至 http://localhost:5001
npm run typecheck  # TypeScript 全量类型检查
npm run build      # 类型检查 + 生产打包
```
# web-admin
