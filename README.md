# 雪夜圣诞树 · Winter Night Christmas Tree

一个基于 Next.js 与 Three.js 打造的纯程序化 3D 冬夜圣诞树交互作品。无外部 3D 模型或贴图资源，所有冷杉针叶、礼盒挂饰、欧风建筑、壁炉客厅、雪山湖林、极光天幕、动态积雪与 3D 烟花均通过几何算法与自定义 GLSL 着色器实时生成。

## 核心特性

- **5 种树形形态平滑渐变**：实景冷杉树（含橡木黄铜树座、礼盒、金边丝绒丝带、香槟珍珠链、带霜松果与双层灯串）、星尘粒子树、极光流光树、六棱折射冰晶树、拖尾萤火树
- **6 个风格迥异的冬夜场景**：
  - 生活空间：冬日街区、壁炉客厅、山麓别墅
  - 自然风景：月下雪原、极光之夜、鎏金暮色
- **丰富灯光与冬夜奇观特效**：
  - 3 种灯串色调（暖金 / 星河 / 彩灯）与 4 种律动模式（柔息 / 流光 / 星闪 / 脉冲）
  - 3D 节庆烟花（金色垂柳、星芒牡丹、土星光环、冰晶流雨，支持点亮联动、单次绽放与连续烟花秀）
  - 星河螺旋丝带、体积空气辉光、极夜流星雨、地面星光涟漪、拖拽/点击 3D 星尘尾迹
- **动态飘雪与实时积雪**：支持细雪、六角冰晶、鹅毛雪及雪量/速度/大小调节，按场景独立累积地面动态积雪并支持一键清除
- **沉浸式交互体验**：
  - 悬浮液态玻璃胶囊底栏，闲置自动静默淡隐，支持一键纯享观景模式
  - 适配桌面与移动端，支持 `prefers-reduced-motion`（减弱动态效果）与 WebGL 上下文丢失兜底

## 快捷操作

- **鼠标 / 触控**：左右拖拽 360° 环视、上下轻拖微调俯仰、轻点洒下星尘、滚轮缩放、双击重置视角
- **键盘快捷键**：
  - `Space`：点亮 / 熄灭星星与灯串
  - `F`：立即绽放礼花
  - `R`：重播成树动画
  - `H` / `Esc`：切换沉浸纯享模式
  - `方向键` / `+` `-` / `0`：环视、俯仰、缩放与重置视角

## 技术栈

- **框架**：Next.js 16.5 (Turbopack · Static Export) + React 19 + TypeScript 5
- **三维与着色器**：Three.js + 自定义 GLSL Shaders + PMREM 环境反射
- **部署托管**：Cloudflare Workers Static Assets / Cloudflare Pages（输出目录 `out/`）
- **包管理**：pnpm

## 本地开发

```bash
pnpm install
pnpm dev
```

启动后访问 `http://localhost:3000`。

构建纯静态生产产物（输出至 `out/`）：

```bash
pnpm build
```

### Cloudflare 部署配置

仓库已内置 [next.config.ts](./next.config.ts)（`output: "export"`）、[wrangler.jsonc](./wrangler.jsonc) 与 [.node-version](./.node-version)（Node `22.14.0`）：

- **Cloudflare Workers（Git 集成默认方式）**：
  - Build command：`pnpm build`
  - Deploy command：`npx wrangler deploy`
  - 若 Cloudflare 中的 Worker 名称不是 `christmas-tree`，请将 `wrangler.jsonc` 中的 `name` 修改为同名
- **Cloudflare Pages**：
  - Framework preset：`Next.js (Static HTML Export)`（或 `None`）
  - Build command：`pnpm build`
  - Build output directory：`out`

## 开源协议与法律声明

- **开源协议**：本项目基于 [MIT License](./LICENSE) 开源，你可以自由使用、修改、分发与商用，仅需保留原版权声明与许可文本。
- **法律声明与免责声明**：本项目完全按「现状（AS IS）」提供，不对任何使用后果承担法律或经济责任，并包含光敏安全与统计说明，详见 [LEGAL.md](./LEGAL.md)。
