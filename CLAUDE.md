# CLAUDE.md

本文件是本项目的 AI 编码助手工作指南。开始任何开发工作前，请先阅读本文件并遵守其中的约定。

相关文档：
- 产品需求：`PRD.md`（做什么）
- 实现思路：`plan.md`（怎么做）

---

## 1. 项目概述

个人博客系统（MyBlog），包含两端：

- **用户端**：访客无需登录，浏览首页、文章详情、关于我。
- **博主管理后台**：账号密码登录，查看文章统计仪表盘，对文章进行增删改查。

核心约束：后台一保存，前台立刻可见；草稿（draft）永不对访客可见。

## 2. 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3 + Vite + TypeScript + Vue Router + Pinia |
| 前端 UI | 管理后台用 Element Plus；用户端手写 CSS（不引入前台 UI 框架） |
| Markdown 渲染 | markdown-it + DOMPurify（渲染后必须过 DOMPurify） |
| 后端 | Node.js + Express + TypeScript |
| 数据库 | SQLite（better-sqlite3），文件位于 `backend/data/blog.db` |
| 认证 | JWT（`jsonwebtoken`）+ bcrypt（`bcryptjs`） |
| 部署 | Docker Compose + Nginx |

## 3. 常用命令

```bash
# 前端（frontend/）
npm install
npm run dev          # 开发服务器，端口 5173，已配置 /api 代理到后端
npm run build        # 产出 dist/，交由 Nginx 托管

# 后端（backend/）
npm install
npm run dev          # 开发模式（文件变更自动重启）
npm run init:db      # 初始化建表 + 写入种子管理员账号
npm run build        # 产出 dist/
npm start            # 运行编译产物，默认端口 3000

# 整体部署（项目根目录）
docker compose up -d --build
```

## 4. 目录结构

```
frontend/
├─ src/
│  ├─ api/          # 所有后端请求集中封装，组件内禁止散落 fetch/axios
│  ├─ router/       # 路由表 + 登录守卫（beforeEach）
│  ├─ views/
│  │  ├─ blog/      # Home.vue / ArticleDetail.vue / About.vue
│  │  └─ admin/     # Login.vue / Dashboard.vue / ArticleList.vue / ArticleForm.vue
│  ├─ components/   # Navbar / Footer / ArticleCard / StatCard 等可复用组件
│  ├─ stores/       # Pinia：登录态、用户信息
│  ├─ styles/       # 全局 CSS 变量、响应式断点、通用样式
│  ├─ App.vue
│  └─ main.ts

backend/
├─ src/
│  ├─ routes/       # 路径定义：auth / articles / stats
│  ├─ controllers/  # 收参数、调 service、按统一格式返回
│  ├─ services/     # 业务逻辑（校验、状态判断、统计计算）
│  ├─ db/           # better-sqlite3 初始化、建表与迁移 SQL
│  ├─ middlewares/  # auth（JWT 校验）、error（统一错误）、logger
│  ├─ utils/
│  └─ app.ts        # Express 应用装配
├─ data/            # SQLite 文件与备份，禁止提交到 git
├─ .env.example     # 环境变量模板，真实 .env 不提交
└─ package.json
```

## 5. 架构规范（必须遵守）

- **前后端分离**：前端只调 HTTP 接口，禁止前端直连数据库。
- **后端四层职责**，不得跨层调用：
  - `routes` 只做路径与中间件绑定；
  - `controllers` 只做参数收集与响应组装，不写业务逻辑；
  - `services` 承载全部业务逻辑与数据校验；
  - `db` 只做 SQL 读写，必须使用参数化查询（防 SQL 注入）。
- **统一响应格式**，所有接口一律返回：

```json
{ "code": 0, "message": "ok", "data": {} }
```

  - `code = 0` 表示成功；业务失败用非 0 的 code，并配合 HTTP 状态码（401 未登录、400 参数错误、404 不存在、500 服务器错误）。
- **统一错误处理**：业务代码抛出错误，由 `error` 中间件统一捕获并转成上面的格式，禁止在 controller 里各自 try/catch 后返回不同结构。
- **鉴权规则**：`POST/PUT/DELETE /api/articles*`、`GET /api/stats`、`POST /api/auth/logout` 必须挂 `auth` 中间件；`GET /api/articles` 与 `GET /api/articles/:id` 公开（只返回 `published`）。
- **配置外置**：端口、JWT 密钥、DB 路径、种子管理员初始密码全部来自 `.env`，代码中禁止硬编码任何密钥或密码。
- **时间统一**：数据库存 ISO 8601 UTC 字符串（`new Date().toISOString()`），前端展示时做本地化。

## 6. 接口与路由约定

页面路由（前端）：

| 路径 | 页面 | 鉴权 |
| --- | --- | --- |
| `/` | 首页 | 公开 |
| `/article/:id` | 文章详情 | 公开 |
| `/about` | 关于我 | 公开 |
| `/admin/login` | 登录 | 公开（唯一无守卫的后台页） |
| `/admin` | 仪表盘 | 需登录 |
| `/admin/articles` | 文章管理 | 需登录 |
| `/admin/articles/new` | 新增文章 | 需登录 |
| `/admin/articles/:id/edit` | 编辑文章 | 需登录 |
| `/:pathMatch(.*)*` | 404 | 公开 |

接口路由（后端）：

| 方法 | 路径 | 用途 | 鉴权 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 账号密码换 JWT | 否 |
| POST | `/api/auth/logout` | 退出登录 | 是 |
| GET | `/api/stats` | 文章统计（总数/已发布/草稿/最新文章） | 是 |
| GET | `/api/articles` | 列表；带 `?all=1` 且有 token 时含草稿 | 否 |
| GET | `/api/articles/:id` | 详情（公开仅 published） | 否 |
| POST | `/api/articles` | 新增 | 是 |
| PUT | `/api/articles/:id` | 编辑 | 是 |
| DELETE | `/api/articles/:id` | 删除 | 是 |

列表接口统一支持 `?page=&pageSize=&keyword=&status=` 分页与筛选。

## 7. 数据库约定

- Schema 定义与迁移脚本放在 `backend/src/db/`，新增字段必须走迁移脚本，禁止手改 `blog.db`。
- `articles.tags` 存 JSON 数组字符串（如 `["vue","ts"]`），V1.0 不拆标签表。
- `articles.status` 仅允许 `published` / `draft`，数据库层用 CHECK 约束兜底。
- 所有写操作使用参数化查询；禁止字符串拼接 SQL。
- `admins.password_hash` 只存 bcrypt 哈希，任何场景不得存明文。

## 8. 前端约定

- 登录 token 存 localStorage，由 Pinia store 统一管理；路由守卫在 `router/` 中实现，未登录访问 `/admin/*` 一律重定向到 `/admin/login`。
- 文章正文渲染流程固定为：`markdown-it` 转 HTML → `DOMPurify.sanitize` → `v-html`，跳过任何一步都不允许。
- 危险操作（删除文章）必须弹二次确认框，确认文案需明确说明不可恢复。
- 所有写操作成功后用 Message/Toast 提示，失败时展示后端返回的 `message`。
- 接口封装集中在 `src/api/`，统一处理 code !== 0、401 跳转登录、网络错误提示。

## 9. 响应式要求（PRD 4.1，必做）

- 三档断点：桌面 ≥1024px、平板 768–1023px、手机 <768px。
- 手机端：导航折叠为汉堡菜单；后台侧边栏折叠为顶部/抽屉菜单；后台表格可横向滚动或降级为卡片。
- 触摸目标不小于 44×44px；正文排版行高 1.6–1.8。
- 全部核心功能（浏览、登录、文章增删改查）在三档断点下均完整可用，不得出现功能缺失。

## 10. Git 与文件安全

- 禁止提交：`backend/data/`、`.env`、`node_modules/`、构建产物（`dist/`）。
- 提交信息使用祈使句，说明"做了什么"，如 `feat: 文章列表分页接口`。
- 破坏性操作（重建数据库、删除迁移脚本）必须先征得用户确认。

## 11. 验收对照

任何功能完成后，对照 `PRD.md` 第 5 节验收标准（AC-01 ~ AC-08）自检，尤其是：

- AC-04：未登录无法访问任何后台页面与写接口。
- AC-06：新增、编辑、删除、查询均可用，删除有二次确认。
- AC-07：后台发布/修改/删除后，用户端展示相应更新。
- AC-08：375px / 768px / 1440px 三档宽度下布局正常、功能可用。
