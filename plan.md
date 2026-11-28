# 个人博客系统 — 整体实现思路（Plan）

> 一句话概括：这套系统就是**一个前台门面 + 一个后台仓库**。访客进前台只看不碰，博主进后台改内容，两边共用同一个数据库——后台一保存，前台立刻变。
>
> 核心推进顺序：**先打通「登录 → 文章接口 → 后台页面」这条后台主线，再喂给前台三个页面，最后做响应式和部署**。这样每一步都能跑起来看效果，不会写到最后才发现接口对不上。

对应文档：产品需求见同目录 `PRD.md`。

---

## 1. 整体架构

数据流主线：

```
访客浏览器 ─┐
            ├─→ Vue 3 前端（一套代码，两套页面）─→ Nginx ─→ Node + Express 接口服务 ─→ SQLite
博主浏览器 ─┘                                  （托管页面 + 转发 /api）
```

分工原则：**前端只负责长什么样，接口只负责做什么，数据库只负责存什么**。三者分开，以后改哪块都不容易把别处弄坏。

| 角色 | 入口 | 能做什么 |
| --- | --- | --- |
| 访客 | 用户端（首页 / 文章详情 / 关于我） | 浏览、阅读，无需登录 |
| 博主 | 管理后台（登录 / 仪表盘 / 文章管理） | 登录后查看统计、增删改查文章 |

---

## 2. 技术选型

| 层 | 选型 | 大白话理由 |
| --- | --- | --- |
| 前端框架 | Vue 3 + Vite + TypeScript | 写页面像搭积木；Vite 启动快；TS 提前把类型错误拦住 |
| 路由 / 状态 | Vue Router + Pinia | 前台后台路由分开管；登录状态放一处 |
| UI | 后台用 Element Plus，前台手写 CSS | 后台表格表单现成省事；前台自己控制排版更好看 |
| Markdown | markdown-it + DOMPurify | 把文章正文转成网页，同时过滤恶意脚本 |
| 后端 | Node.js + Express | 和前端同一门语言，接口写起来轻快 |
| 数据库 | SQLite（better-sqlite3） | 一个文件就是一个库，备份=复制文件，个人博客绰绰有余 |
| 登录 | JWT + bcrypt | 登录发一张「门票」，密码只存加密后的串 |
| 部署 | Docker Compose + Nginx | 一条命令起全套，环境不再「在我机器上能跑」 |

**备选方案**：如果更熟 Java 或 Python，后端换成 Spring Boot / FastAPI + MySQL 也完全成立，接口约定不变。

---

## 3. 架构规范（几条硬规矩）

- **前后端分离**：前端只调接口，不在页面里直接碰数据库。
- **后端四层**：`routes`（接路径）→ `controllers`（收参数）→ `services`（做业务逻辑）→ `db`（读写数据），一层只干一层的活。
- **统一返回格式**：所有接口都返回 `{ code, message, data }`，前端只写一套错误处理。
- **统一鉴权**：`/api/articles` 的写操作（增改删）和 `/api/stats` 挂中间件，没带有效 token 直接拦掉。
- **配置外置**：端口、JWT 密钥、数据库路径全放 `.env`，不写死在代码里。
- **时间统一**：库里存 ISO 8601 字符串，前端再按本地格式显示。
- **请求集中封装**：前端所有请求写在 `src/api/`，组件里不散落 `fetch`。

---

## 4. 项目目录结构

```
myblog/
├─ frontend/
│  ├─ src/
│  │  ├─ api/            # 所有请求集中封装
│  │  ├─ router/         # 前台/后台路由 + 登录守卫
│  │  ├─ views/
│  │  │  ├─ blog/        # Home.vue  ArticleDetail.vue  About.vue
│  │  │  └─ admin/       # Login.vue  Dashboard.vue  ArticleList.vue  ArticleForm.vue
│  │  ├─ components/     # Navbar Footer ArticleCard StatCard 等
│  │  ├─ styles/         # 全局变量 + 响应式断点
│  │  ├─ App.vue
│  │  └─ main.ts
│  ├─ index.html
│  └─ vite.config.ts
├─ backend/
│  ├─ src/
│  │  ├─ routes/         # auth / articles / stats
│  │  ├─ controllers/    # 接参数、返结果
│  │  ├─ services/       # 业务逻辑
│  │  ├─ db/             # 建表 + 初始化数据
│  │  ├─ middlewares/    # 鉴权、错误处理、日志
│  │  ├─ utils/
│  │  └─ app.ts
│  ├─ data/              # SQLite 文件与备份（不进 git）
│  ├─ .env.example
│  └─ package.json
├─ docker-compose.yml
├─ nginx.conf
└─ README.md
```

---

## 5. 路由设计

### 页面路由

同一个前端应用，靠路径区分两个端。

| 路径 | 页面 | 说明 |
| --- | --- | --- |
| `/` | 首页 | 访客文章列表 |
| `/article/:id` | 文章详情 | 按 id 取文章 |
| `/about` | 关于我 | 个人介绍 |
| `/admin/login` | 登录 | 唯一不放守卫的后台页 |
| `/admin` | 仪表盘 | 需登录 |
| `/admin/articles` | 文章管理 | 需登录 |
| `/admin/articles/new` | 新增文章 | 需登录 |
| `/admin/articles/:id/edit` | 编辑文章 | 需登录 |
| `/:pathMatch(.*)*` | 404 | 兜底页 |

### 接口路由

| 方法 | 路径 | 用途 | 鉴权 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 账号密码换 token | 否 |
| POST | `/api/auth/logout` | 退出登录 | 是 |
| GET | `/api/stats` | 文章统计 | 是 |
| GET | `/api/articles` | 文章列表（公开只返回已发布） | 否 |
| GET | `/api/articles/:id` | 文章详情 | 否 |
| POST | `/api/articles` | 新增文章 | 是 |
| PUT | `/api/articles/:id` | 编辑文章 | 是 |
| DELETE | `/api/articles/:id` | 删除文章 | 是 |

后台列表复用 `GET /api/articles?all=1`，带 token 时能看到草稿。

---

## 6. 数据库 Schema

就两张表：文章表 + 管理员表。

```sql
CREATE TABLE articles (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT    NOT NULL,
  summary    TEXT    NOT NULL DEFAULT '',
  content    TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'published'
             CHECK (status IN ('published','draft')),
  tags       TEXT    NOT NULL DEFAULT '[]',
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL,
  updated_at TEXT    NOT NULL
);
CREATE INDEX idx_articles_status_time ON articles(status, created_at DESC);

CREATE TABLE admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
```

- 标签先用 JSON 字符串存，V1.0 只做展示够用了；以后要按标签筛选再拆成独立表。
- 草稿和已发布用 `status` 区分，前台查询只认 `published`。
- 密码只存 bcrypt 哈希，明文绝不入库。

---

## 7. 实现步骤（每一步做完都能看到东西）

| 阶段 | 内容 | 完成标志 |
| --- | --- | --- |
| 1. 打地基 | 建前后端目录、装依赖、配 `vite.config.ts` 代理、写 `.env.example`、初始化 Git | 前后端都能启动 |
| 2. 数据库 + 后端骨架 | 执行建表 SQL，写统一响应/错误处理，准备种子管理员账号（密码 bcrypt 加密） | 接口层可访问数据库 |
| 3. 登录闭环 | 先做接口再做页面，配 token 存储、路由守卫、退出登录 | 未登录进不了后台 |
| 4. 文章接口 | 先列表和详情（前台要用），再新增/编辑/删除和统计接口，全部挂鉴权 | 接口全通 |
| 5. 后台页面 | 仪表盘统计卡片 → 文章表格（搜索/筛选/分页）→ 编辑表单 → 删除二次确认 | 后台可完整管理文章 |
| 6. 前台页面 | 首页卡片列表 → 详情页 Markdown 渲染 → 关于我，共用导航栏和页脚 | 访客可完整浏览 |
| 7. 响应式打磨 | 按 375 / 768 / 1440 三档检查，手机端菜单折叠、后台表格可横滑 | 对照 PRD 验收标准逐条通过 |
| 8. 联调与上线 | 前后端串起来跑完整流程，容器化部署、配 HTTPS、设数据库备份 | 线上可访问 |

> 顺序说明：把「后台接口」放在「前台页面」前面，是因为前台要展示的数据得先有接口喂给它。

---

## 8. 部署方案

### 推荐：单机 Docker Compose

```
域名 + HTTPS 证书
        ↓
云服务器（Docker Compose）
  ┌──────────┐    ┌──────────┐    ┌──────────┐
  │  Nginx   │──→ │ Node API │──→ │  SQLite  │
  │ 页面+反代│    │ 登录+文章│    │ 数据卷   │
  └──────────┘    └──────────┘    └────┬─────┘
                                       ↓
                                  每日自动备份
```

- 前端 `npm run build` 出静态文件交给 Nginx 托管。
- Nginx 把 `/api` 开头的请求转发给 Node 容器。
- SQLite 文件挂数据卷，容器重建也不丢；每天定时复制到备份目录。
- HTTPS 用 Let's Encrypt 免费证书自动续期。
- 更新流程：服务器上 `git pull` → `docker compose up -d --build`；保留上一版镜像方便回滚。

### 备选：前后端分离托管

前端放 Vercel、后端放 Render，更省心，但 SQLite 要换成托管数据库，改造量反而更大。个人博客推荐上面的单机 Docker 方案。

---

## 9. 下一步

技术栈确认为 **Vue 3 + Node/Express + SQLite** 后即可开工。也可以指定先做某一块，例如先把后端接口和登录跑通，或先把前台页面搭出来。
