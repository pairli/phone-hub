# Phone Hub

公司机架手机资产与 Wi-Fi 快速重连管理平台，单服务 / 单容器轻量架构，内置 SQLite 数据持久化。

## 核心功能

- **1:1 实物机架看板 & 列表视图**：按真实物理机架（默认 **5 排 × 9 列**，可自由增删机架与调整排/列）网格化还原每台手机与空槽位；支持**拖拽移动槽位或互换两台手机位置**、点击手机直接查看信息/删除或扫码重连；随时切换列表视图。
- **「今晚接听」重点标记**：针对每日轮换晚间接听电话的场景，支持一键将指定机位标记为「今晚接听」（机架高亮紫色标识）、按今晚接听快速筛选，以及一键清空当日标记方便次日重新排班。
- **独立 Wi-Fi 密码库**：集中维护 Wi-Fi SSID、密码、加密方式、频段与路由器位置；修改一次密码，所有关联设备自动同步。
- **断链快速重连（二维码 + 一键复制）**：本地生成标准 Wi-Fi 连接二维码（`WIFI:T:...`），手机相机一扫即可重连；密码默认隐藏，支持显示与一键复制。
- **双口令权限分离**：
  - `VIEWER_PASSWORD`：普通用户口令（查看设备与手机号、查看与修改设备备注、标记「今晚接听」、拖拽调整机架位置、切换设备当前连接的 Wi-Fi、查看该设备选中 Wi-Fi 的密码与扫码重连；不可查看或编辑 Wi-Fi 密码库）。
  - `ADMIN_PASSWORD`：管理员口令（全量权限：管理 Wi-Fi 密码库、增删改设备与机架、批量导入）。
- **Excel / CSV 批量导入导出**：支持导出 `.xlsx` / `.csv`（含 UTF-8 BOM 防乱码），支持下载导入模板、上传前预校验预览，并自动按设备编号更新或创建缺失 Wi-Fi。

## 技术栈

- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + **shadcn/ui** (Radix UI + Lucide Icons)
- **后端**：Node.js 22 + Hono + 内置 `node:sqlite`
- **部署**：纯单容器 Docker（前端静态文件由同一 Node 进程托管，零外部数据库依赖）

## 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 复制环境变量配置（按需修改口令）
cp .env.example .env

# 3. 启动前后端开发服务（前端 http://localhost:5173，后端 http://localhost:3001）
npm run dev
```

> 若想在本地首次启动时写入示例机架数据，可在 `.env` 中设置 `SEED_DEMO_DATA=true`。

## 云服务器单容器部署（推荐）

```bash
# 1. 拉取代码
git clone https://github.com/pairli/phone-hub.git
cd phone-hub

# 2. 创建生产环境变量（务必修改口令和 SESSION_SECRET！）
cp .env.example .env
vim .env

# 3. 启动单容器服务
docker compose up -d --build

# 国内服务器若 npm 下载较慢，可指定淘宝镜像源加速构建：
# NPM_REGISTRY=https://registry.npmmirror.com docker compose up -d --build
```

- SQLite 数据库持久化在宿主机的 `./data/phone-hub.db`，备份只需定时拷贝该文件即可。
- 生产环境建议在云服务器前置 Nginx / Caddy 配置 HTTPS，并在 `.env` 中将 `COOKIE_SECURE=true`。

## 直接 Node.js / PM2 部署

```bash
npm ci
npm run build
# 使用 PM2 启动
pm2 start dist-server/index.js --name phone-hub
```
