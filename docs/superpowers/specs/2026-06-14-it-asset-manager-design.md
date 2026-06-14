# IT Asset Management System — 设计规格书

> 日期: 2026-06-14
> 状态: 待评审

## 1. 项目概述

面向 IT 桌面运维岗位的个人资产管理系统，涵盖硬件、软件、网络设备、外设的全生命周期管理：登记 → 领用 → 维保 → 报废。

**定位**：个人使用工具 + 面试作品（可在线演示）。

## 2. 技术栈

| 层次 | 选型 | 理由 |
|------|------|------|
| 后端 | Node.js + Fastify | 与 AI 平台技术栈一致，经验复用 |
| 前端 | Vue 3 + Element Plus | 蓝白配色，侧边栏布局，企业风格 |
| 数据库 | SQLite (Prisma ORM) | 单文件，零配置，拷贝即备份 |
| 部署 | 单命令启动 | 个人工具不需要 Docker |

## 3. 数据库设计

### Asset 主表（所有类型共用）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | Int | 主键，自增 |
| asset_code | String | 资产编号（如 IT-2024-001） |
| name | String | 资产名称 |
| type | Enum | hardware / software / network / peripheral / other |
| brand | String | 品牌 |
| model | String | 型号 |
| serial_number | String | 序列号 |
| price | Int | 购买价格（元） |
| purchase_date | Date | 购买日期 |
| warranty_expiry | Date | 保修到期 |
| status | Enum | available / assigned / maintenance / scrapped |
| location | String | 存放位置 / 使用人 |
| notes | String | 备注 |
| created_at | DateTime | 创建时间 |
| updated_at | DateTime | 更新时间 |

### Hardware（硬件扩展）

| 字段 | 类型 | 说明 |
|------|------|------|
| asset_id | Int | 关联 Asset |
| cpu | String | CPU 型号 |
| ram | String | 内存大小 |
| disk | String | 硬盘大小 |
| os | String | 操作系统 |
| mac_address | String | MAC 地址 |

### Software（软件扩展）

| 字段 | 类型 | 说明 |
|------|------|------|
| asset_id | Int | 关联 Asset |
| version | String | 版本号 |
| license_key | String | 许可证 Key |
| seats | Int | 授权数量 |
| expiry_date | Date | 到期日期 |

### NetworkDevice（网络设备扩展）

| 字段 | 类型 | 说明 |
|------|------|------|
| asset_id | Int | 关联 Asset |
| device_type | String | 类型（交换机/路由器/防火墙） |
| ip_address | String | 管理 IP |
| port_count | Int | 端口数 |
| firmware | String | 固件版本 |
| rack_location | String | 机柜位置 |

### Assignment（领用记录）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | Int | 主键 |
| asset_id | Int | 关联 Asset |
| assignee | String | 领用人 |
| department | String | 部门 |
| assigned_date | Date | 领用日期 |
| expected_return | Date | 预计归还 |
| returned_date | Date | 实际归还（null = 未归还） |
| notes | String | 备注 |

### Maintenance（维保记录）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | Int | 主键 |
| asset_id | Int | 关联 Asset |
| type | Enum | repair / maintenance / upgrade |
| description | String | 问题描述/处理内容 |
| cost | Int | 费用（元） |
| provider | String | 服务商 |
| date | Date | 维保日期 |
| technician | String | 处理人 |

## 4. 功能模块与页面

```
侧边栏导航
├── 📊 仪表盘
│   ├── 资产总览卡片（总数/在库/领用中/维修中）
│   ├── 类型分布饼图
│   └── 最近操作记录
│
├── 💻 资产列表
│   ├── 筛选：类型 + 状态 + 搜索
│   ├── 表格展示 + 分页
│   ├── 新增 / 编辑 / 删除
│   └── 详情页（含扩展信息 + 领用历史 + 维保记录）
│
├── 📝 领用管理
│   ├── 快速登记：选资产 → 填领用人 → 确定
│   ├── 归还操作
│   └── 领用历史列表
│
├── 🔧 维保记录
│   ├── 新增维保
│   └── 维保历史列表
│
└── 📊 报表
    └── 资产总表导出（CSV）
```

## 5. API 设计

所有接口返回 JSON，前端通过 Vite proxy 转发到 `/api`。

### 资产 `/api/assets`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/assets` | 资产列表（支持 ?type=&status=&search=&page=） |
| GET | `/api/assets/:id` | 资产详情（含扩展信息 + 领用记录 + 维保记录） |
| POST | `/api/assets` | 新增资产（含扩展字段） |
| PUT | `/api/assets/:id` | 编辑资产 |
| DELETE | `/api/assets/:id` | 删除资产 |

### 领用 `/api/assignments`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/assignments` | 登记领用 |
| PUT | `/api/assignments/:id/return` | 归还 |
| GET | `/api/assignments` | 领用列表（?asset_id=） |

### 维保 `/api/maintenances`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/maintenances` | 新增维保记录 |
| GET | `/api/maintenances` | 维保列表（?asset_id=） |

### 统计 `/api/statistics`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/statistics` | 仪表盘数据（各类数量 + 类型分布） |

### 导出

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/assets/export` | 导出 CSV |

## 6. 前端页面

| 路由 | 页面 | Element Plus 组件 |
|------|------|------------------|
| `/` | 仪表盘 | el-row, el-col, el-card, 图表 |
| `/assets` | 资产列表 | el-table, el-pagination, el-dialog(表单) |
| `/assets/:id` | 资产详情 | el-descriptions, el-timeline |
| `/assignments` | 领用管理 | el-table, el-tag(状态) |
| `/maintenances` | 维保记录 | el-timeline, el-table |

**色调**：Element Plus 默认蓝色主题，配合侧边栏白底灰边，专业企业风格。

## 7. 项目结构

```
it-asset-manager/
├── client/                  # Vue 3 前端
│   ├── src/
│   │   ├── views/           # Dashboard, AssetList, AssetDetail, Assignments, Maintenances
│   │   ├── components/      # AssetForm, AssetTable, StatCard, Sidebar
│   │   ├── stores/          # Pinia
│   │   ├── api/             # Axios 封装
│   │   └── router/          # 路由
│   └── package.json
├── server/
│   ├── src/
│   │   ├── app.js           # Fastify 启动
│   │   ├── routes/          # assets, assignments, maintenances, statistics
│   │   └── prisma/
│   │       └── schema.prisma
│   └── package.json
└── README.md
```

## 8. 开发顺序

| 阶段 | 内容 |
|------|------|
| 1 | 项目脚手架 + Prisma 模型 + SQLite |
| 2 | 资产 CRUD API |
| 3 | 资产列表 + 表单页面 |
| 4 | 仪表盘 + 图表 |
| 5 | 领用管理 |
| 6 | 维保记录 |
| 7 | CSV 导出 |
