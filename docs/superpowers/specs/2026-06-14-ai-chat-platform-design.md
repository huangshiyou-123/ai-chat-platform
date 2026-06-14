# AI Chat Platform — 设计规格书

> 日期: 2026-06-14
> 状态: 待评审

## 1. 项目概述

**AI 聊天变现平台**，面向国内普通用户，提供基于国产大模型的 AI 对话服务，通过套餐订阅 + 按量付费实现变现。

### 核心定位

- **客户**: 国内普通用户（非开发者）
- **形式**: 自有网页端聊天，不做 API Key 分发
- **后端模型**: 国产模型（DeepSeek、通义千问、智谱 GLM、百度文心等）
- **收费**: 套餐订阅为主 + 可单购次数包

---

## 2. 技术栈

| 层次 | 选型 | 理由 |
|------|------|------|
| 后端 | Node.js + Fastify | 全栈 JS，异步 I/O 天然适合 SSE 代理，学习成本低 |
| 前端 | Vue 3 + Element Plus | 国内生态最好，中文文档完善，开箱即用 |
| 数据库 | PostgreSQL | 免费稳定，处理用户账户和计费数据可靠 |
| 部署 | 单机 Docker | 快速上线，成本低 |

---

## 3. 系统架构

```
用户浏览器 (Vue 3 聊天页面 / 个人中心)
       │ HTTPS
Nginx 反向代理 (HTTPS 终结 / 静态资源 / Gzip)
       │
Node.js 后端 (Fastify)
  ├── 用户认证 (手机号 + 短信验证码)
  ├── 聊天代理 (SSE 流式转发)
  └── 计费/套餐管理 (用量统计)
       │
PostgreSQL
  用户 / 会话 / 用量 / 套餐 / 订单
       │
第三方 AI API
  DeepSeek · 通义千问 · 智谱GLM · 百度文心
```

### AI 请求代理模式

采用 **直接代理转发**（非消息队列）：

```
用户浏览器 → 后端 → DeepSeek/通义千问 → 后端(SSE 转发) → 用户浏览器
```

- 后端充当反向代理，收到请求立即转发，流式响应逐块推送
- 初期用户量不大，直接代理足够；后期可演进到消息队列方案

---

## 4. 数据库设计

### 用户相关

| 表 | 核心字段 | 说明 |
|----|---------|------|
| **users** | id, phone, password_hash, nickname, avatar, role(普通/管理员), created_at | 用户基础信息 |
| **sms_codes** | phone, code, type(登录/注册), expires_at, used | 短信验证码，过期自动清理 |

### 计费相关

| 表 | 核心字段 | 说明 |
|----|---------|------|
| **plans** | id, name, price, tokens_included, duration_days, is_active | 套餐定义（管理员配置） |
| **user_plans** | user_id, plan_id, purchased_at, expires_at, tokens_remaining | 用户已购套餐及剩余 token |
| **transactions** | user_id, type(充值/消费/过期), amount, balance_after, note, created_at | 账变流水，不可篡改 |
| **recharge_orders** | user_id, amount, tokens, status(待处理/已完成), created_by(管理员) | 手动充值记录 |

### 聊天相关

| 表 | 核心字段 | 说明 |
|----|---------|------|
| **conversations** | id, user_id, title, model, created_at | 对话列表 |
| **messages** | id, conversation_id, role(用户/助手), content, tokens_used, model, created_at | 消息记录 |
| **usage_logs** | user_id, model, tokens_in, tokens_out, cost, conversation_id, created_at | 用量明细（统计和审计） |

### 模型配置

| 表 | 核心字段 | 说明 |
|----|---------|------|
| **models** | id, name, display_name, provider, api_endpoint, api_key(加密存储), price_per_1k_tokens, is_active | 可用模型列表 |

### 关键约束

- 密码 bcrypt 哈希，API Key AES 加密存储
- token 消耗从 `user_plans.tokens_remaining` 扣减，同时写入 `transactions` 流水
- 手动充值由管理员在后台操作

---

## 5. API 接口设计

### 认证 `/api/auth`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/send-code` | 发送短信验证码（同号 60s 限 1 次） |
| POST | `/api/auth/login` | 手机号 + 验证码登录，返回 JWT（7 天有效） |
| GET | `/api/auth/me` | 获取当前用户信息 |
| POST | `/api/auth/refresh` | 刷新 JWT |

### 聊天 `/api/chat`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/chat/conversations` | 我的对话列表（分页） |
| POST | `/api/chat/conversations` | 创建新对话 |
| POST | `/api/chat/conversations/:id/send` | 发送消息 → SSE 流式返回（核心接口） |
| GET | `/api/chat/conversations/:id/messages` | 获取对话消息历史 |
| DELETE | `/api/chat/conversations/:id` | 删除对话 |

### 套餐 `/api/plans`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/plans` | 可购买的套餐列表 |
| GET | `/api/user/plans` | 我的已购套餐及剩余额度 |

### 管理后台 `/api/admin`（管理员）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/admin/users` | 用户列表 |
| POST | `/api/admin/recharge` | 手动给用户充值 |
| GET | `/api/admin/statistics` | 运营数据概览 |

### 核心消息发送流程

```
1. JWT 鉴权
2. 校验用户是否可用（有余额且套餐未过期）
3. 用户消息落库
4. 拼接系统 prompt + 历史消息，调 AI API（SSE 代理转发）
5. 每个 chunk → 立即 write 给前端
6. 流结束 → 落库 AI 回复 + 记录 usage_log → 扣减 token
```

---

## 6. 前端页面结构

### 登录页 `/login`

- 手机号 + 验证码登录
- 登录即注册，未注册自动创建账号

### 聊天主页 `/`（需登录）

- 左侧：对话列表，支持新建/切换/删除
- 右侧：聊天区域，流式输出
- 顶部：模型选择下拉
- 底部：剩余 Token 显示 + 输入框 + 发送

### 个人中心 `/profile`

- 我的套餐及剩余额度
- 消费记录
- 充值记录

### 管理后台 `/admin`（仅管理员）

- 用户管理（列表、搜索）
- 手动充值操作
- 运营数据概览卡片

### 响应式设计

移动端对话列表收起，全屏聊天，Element Plus 响应式布局。

---

## 7. 安全与风控

| 层面 | 措施 |
|------|------|
| 接口防护 | JWT 鉴权 + 频率限制（登录 60s/次，聊天 3s/次） |
| 验证码 | 短信验证码 5 分钟有效期 |
| 数据安全 | 密码 bcrypt、API Key AES 加密、日志不记录敏感字段 |
| 内容审核 | 百度内容审核 API（用户输入 + AI 输出） |
| 防刷 | 同 IP 注册频率限制、验证码单日上限 |
| 合规 | 《用户协议》《隐私政策》、域名备案 + ICP |

---

## 8. 部署方案

**初期**: 阿里云/腾讯云 2核4G 轻量服务器
- Nginx（HTTPS + 前端静态文件）
- Node.js 后端（pm2 守护）
- PostgreSQL
- 短信服务

**开发阶段**: 本地开发，无需服务器

**上线后扩展**: 加机器 → Nginx 负载均衡 → PostgreSQL 读写分离

---

## 9. 项目代码结构

```
ai-chat-platform/
├── client/                  # Vue 3 前端
│   ├── src/
│   │   ├── views/           # 登录、聊天、个人中心、管理后台
│   │   ├── components/      # 聊天框、对话列表、输入区、加载动画
│   │   ├── stores/          # Pinia 状态管理
│   │   ├── api/             # axios 封装、API 调用
│   │   └── router/          # 路由守卫
│   └── package.json
├── server/                  # Node.js 后端
│   ├── src/
│   │   ├── routes/          # auth, chat, plans, admin
│   │   ├── services/        # AI 模型适配层、计费、短信
│   │   ├── middlewares/     # JWT 鉴权、频率限制、日志
│   │   ├── models/          # 数据库操作
│   │   ├── utils/           # token 计算、加密
│   │   └── app.js           # Fastify 启动入口
│   ├── migrations/          # 数据库迁移
│   └── package.json
└── docker-compose.yml       # PostgreSQL + 后端一键启动
```

---

## 10. 开发顺序

| 阶段 | 内容 | 关键产出 |
|------|------|---------|
| 1 | 项目脚手架 + 数据库 + 用户认证 | 注册登录跑通 |
| 2 | AI 模型适配层 + SSE 代理 | 发消息收到流式回复 |
| 3 | 套餐 + 计费 + 用量扣减 | 消费链路闭环 |
| 4 | 管理后台 + 手动充值 | 运营基础能力 |
| 5 | 前端 UI 打磨 + 移动端适配 | 可对外服务 |
| 6 | 部署上线 + 域名备案 | 正式运营 |
