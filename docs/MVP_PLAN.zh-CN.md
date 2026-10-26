# Model Portfolio Centralized Operations Engine — MVP 计划

版本：0.1  
状态：团队开工基线  
建议周期：5 个工作日  

## 1. MVP 要回答的问题

> 一个中立、共享、可审计的操作记录，能否减少另类投资模型组合从“发布”到“确认、审批、生命周期处理和对账”过程中的状态不确定性与人工核对工作？

本 MVP 是业务流程验证，不是交易、估值或适当性系统。它演示 DTCC 型基础设施如何协调数据、权限、状态和审计记录，同时保留市场参与者原有的决策权。

## 2. 演示故事

建议只完成一条端到端的黄金路径，再补两条异常路径：

1. 模型策略师创建并发布 `Model Version 2.0`，其中包含一个另类投资产品及目标配置。
2. 系统验证标识符、版本、权重、有效日期和接收方权限，并生成权威 instruction。
3. 平台/家庭办公室收到 instruction，确认收讫并做出 `APPROVE`、`APPROVE_WITH_EXCEPTION` 或 `REJECT` 决策。
4. 运营方登记认购、资本调用、分配或估值等生命周期事件。
5. 平台提交预期值与实际值的对账结果。
6. 所有参与方在共享时间线上看到同一版本、当前状态、未解决异常和完整审计链。

异常路径：

- 权重合计不是 100%，发布被阻止并给出可解释的校验错误。
- 接收方以流动性/资格限制为由批准但保留例外；该例外必须在时间线和对账结果中保留。

## 3. 范围

### In scope

- 角色模拟：Strategist、Platform/Home Office、Operations、Auditor。
- 模型与不可变版本管理。
- 标准化配置项：产品 ID、资产类型、目标权重、承诺/配置意图。
- 发布、确认、审批、例外、生命周期事件和对账。
- 共享状态面板与单 instruction 审计时间线。
- 合成数据、确定性业务规则和可复现 demo。
- REST API 与 OpenAPI 生成的前端类型。

### Out of scope

- 真实交易下单、资金移动、清算或托管记账。
- 实际 DTCC、AIP、券商、托管行或资产管理公司集成。
- 真实客户 PII、资格文件或生产凭证。
- 自动投资建议、客户适当性判断、NAV 计算或业绩归因。
- 生产级 IAM、电子签名、消息总线、多租户计费或灾备。

## 4. 关键设计原则

1. **Contract first**：`contracts/openapi.yaml` 是 API 唯一事实来源。前端不得手写重复接口类型。
2. **Append-only audit**：业务动作生成不可修改的事件；当前状态由事件驱动更新。
3. **Idempotent write**：所有写请求使用 `Idempotency-Key`，防止重试产生重复事件。
4. **Optimistic concurrency**：可变资源返回 `version`；更新时校验，防止并发覆盖。
5. **Money is decimal**：金额使用字符串化十进制和 ISO 4217 币种，不用浮点数。
6. **UTC on the wire**：API 时间戳统一为 ISO 8601 UTC；界面可转成本地时区。
7. **Explainable state**：任何状态都能追溯到操作者、时间、原因和上一事件。
8. **No real PII**：仓库、日志、截图和演示环境只允许合成数据。

## 5. 推荐技术方案

### 应用栈

- Web：React + TypeScript + Vite。
- API：FastAPI + Pydantic + SQLAlchemy。
- 数据库：本地 SQLite；共享/部署环境 PostgreSQL。
- 数据迁移：Alembic。
- 契约：OpenAPI 3.1；通过生成器产出 TypeScript client/types。
- 测试：Pytest（API/规则）、Vitest（前端）、Playwright（黄金路径 E2E）。
- 本地编排：Docker Compose；前期也允许 Web/API 分别运行。

选择理由：三人团队可以快速启动；Python 适合金融规则与合成数据；TypeScript 前端可从 OpenAPI 自动生成类型；SQLite 到 PostgreSQL 的切换成本较低。

### 逻辑架构

```mermaid
flowchart LR
  U[Role-based demo UI] -->|generated API client| A[FastAPI]
  A --> V[Validation + workflow rules]
  A --> S[(Operational state)]
  A --> E[(Append-only audit events)]
  A --> O[OpenAPI contract]
  T[Contract/API/E2E tests] --> O
  T --> A
```

### 建议仓库结构

```text
/
├── apps/
│   ├── web/                 # React UI
│   └── api/                 # FastAPI service
├── contracts/
│   └── openapi.yaml         # 共享接口基线
├── packages/
│   └── api-client/          # 自动生成，禁止手改
├── data/
│   └── synthetic/           # 演示数据
├── docs/
│   ├── MVP_PLAN.zh-CN.md
│   └── decisions/           # 简短 ADR
├── tests/
│   └── e2e/
├── docker-compose.yml
└── README.md
```

## 6. 核心领域模型

| 实体 | 作用 | 关键字段 |
|---|---|---|
| Participant | 参与机构 | `id`, `name`, `type` |
| ModelPortfolio | 模型组合主记录 | `id`, `name`, `strategistParticipantId` |
| ModelVersion | 不可变发布版本 | `id`, `modelId`, `version`, `effectiveAt`, `status` |
| Allocation | 版本内配置项 | `productId`, `assetClass`, `targetWeight`, `intentType` |
| Instruction | 一次面向接收方的操作工作项 | `id`, `modelVersionId`, `recipientId`, `status`, `dueAt` |
| Acknowledgement | 接收确认 | `instructionId`, `actorId`, `acknowledgedAt` |
| Decision | 审批决定 | `decision`, `reasonCode`, `comment` |
| LifecycleEvent | 另类投资生命周期事件 | `eventType`, `amount`, `currency`, `effectiveAt` |
| Exception | 显式偏差或阻塞 | `code`, `severity`, `status`, `details` |
| Reconciliation | 预期与实际对账 | `expectedAmount`, `actualAmount`, `variance`, `status` |
| AuditEvent | 不可变审计事件 | `eventId`, `eventType`, `actor`, `occurredAt`, `payload` |

MVP 状态机：

```text
PUBLISHED -> ACKNOWLEDGED -> UNDER_REVIEW -> APPROVED
                                      \-> APPROVED_WITH_EXCEPTION
                                      \-> REJECTED
APPROVED / APPROVED_WITH_EXCEPTION -> IN_PROGRESS -> RECONCILED
```

禁止客户端直接设置状态。客户端只能提交业务动作，服务端按规则迁移状态并记录事件。

## 7. API 协作规则

当前接口基线见 [`../contracts/openapi.yaml`](../contracts/openapi.yaml)。团队必须遵循：

- 所有 endpoint 位于 `/api/v1`。
- ID 使用 UUID；百分比使用 `0.000000`–`1.000000` 的十进制字符串。
- 错误统一为 `ErrorResponse`，包含稳定的机器码 `code` 和可读 `message`。
- POST 必须接收 `Idempotency-Key`；相同 key 和 body 返回原结果，相同 key 不同 body 返回 `409`。
- 新字段优先设计为 optional，避免破坏并行开发。
- 删除/改名 endpoint、字段或 enum 值属于 breaking change，必须先升级契约版本并由三人确认。
- 前端先用 OpenAPI mock 开发；后端通过 contract tests 保证响应与 schema 一致。

### 接口变更流程

1. 先提交只改 `contracts/openapi.yaml` 的 PR，并写清用例与兼容性影响。
2. 至少由前端和后端各一人 review。
3. 合并后重新生成 `packages/api-client`。
4. 前后端分别实现；CI 执行 schema lint、生成差异检查和 contract tests。
5. 当天集成，避免长期分支同时修改同一接口。

## 8. 三人并行分工

角色先按 A/B/C 占位，开工会后映射到姓名。每个人仍需 review 另一个人的 PR。

| Owner | 主责 | Days 1–2 | Days 3–5 |
|---|---|---|---|
| A — Product/UI | 场景、页面、前端状态与 demo 脚本 | 页面骨架、角色切换、发布页与收件箱 | 详情/时间线、dashboard、联调与演示打磨 |
| B — API/Domain | 契约、数据模型、状态机、校验与审计 | 数据库模型、发布/确认/决策 API、审计事件 | 资本调用/对账 API、错误处理、API 测试 |
| C — Data/Integration | 合成数据、客户端生成、CI、E2E、部署 | fixtures、OpenAPI generation、基础 CI 与启动脚本 | 黄金路径 E2E、部署、指标与 demo reset |

共同责任：

- A 是需求验收人，B 是 API contract owner，C 是集成与发布 owner。
- 任一 owner 不得单独批准自己负责区域的 breaking change。
- 每天固定一次 15 分钟接口/阻塞同步；其余事项写入 issue 或 PR。

## 9. 5 个工作日计划

### Day 1：冻结契约并跑通骨架

- 上午确认黄金路径、三人 owner 和统一术语；冻结 OpenAPI v0.1。
- 初始化 Git 远端、保护 `main`，创建 Web、API、数据库和测试骨架。
- 准备固定参与方、一个模型和 8–12 条合成数据。
- 生成 TypeScript API client；三人本地跑通 `/health`、Web 首页和数据库 seed。

验收：三台开发环境可启动；前端通过生成 client 调用 `/health`；`main` 的 CI 为绿色。

### Day 2：完成 Publish + Review 后端闭环

- 实现草稿版本、权重校验、发布和 instruction 生成。
- 实现确认、批准、带例外批准及服务端状态机。
- 所有写操作支持幂等；关键动作写入 append-only audit event。
- 前端完成发布页和接收方收件箱，可先使用 mock 数据联调。

验收：合法版本可以发布；非法权重被阻止；重复请求不会生成重复事件；同一 instruction 的状态一致。

### Day 3：完成前端黄金路径

- 发布页接入真实 API。
- 完成角色切换、收件箱、instruction 详情、审批和审计时间线。
- 实现一种重点生命周期动作：`CAPITAL_CALL`。
- 实现 expected/actual 对账与 variance 计算。

验收：不操作数据库即可完成“发布 → 确认 → 带例外批准 → 资本调用 → 对账”。

### Day 4：集成、Dashboard 与测试

- 完成最小 dashboard：逾期确认、未解决例外、对账完成率。
- 加入 API contract、状态机和黄金路径 E2E 测试。
- 完成一键 seed/reset、Docker 启动、README 和共享演示环境。
- 冻结功能；Day 4 结束后不再接受新增需求。

验收：全新环境可按 README 启动；黄金路径 E2E 通过；所有 API 响应符合 OpenAPI schema。

### Day 5：修复、彩排与发布

- 上午只修 P0/P1 集成问题，完成空状态和主要错误提示。
- 至少两次 5 分钟完整彩排，其中一次演示权重错误或对账差异。
- 准备演示数据、截图、已知限制和失败时的录屏备份。
- 锁定 `main`，打 `v0.1.0-demo` tag。

验收：任意一名组员都能独立完成演示，且审计员可从对账差异追溯到原始发布版本。

## 10. Git 与质量门禁

小团队采用短分支 trunk-based flow：

- `main` 始终可运行、受保护，不直接 push。
- 分支格式：`feat/123-publish-model`、`fix/145-idempotency`、`docs/contract-rules`。
- PR 尽量小于 400 行有效改动，至少 1 人批准；契约变更至少 2 人批准。
- 使用 squash merge；commit 建议采用 Conventional Commits。
- CI 必须通过：format/lint、unit tests、OpenAPI validation、generated-client clean check、E2E smoke。
- 不提交 `.env`、密钥、数据库文件、真实客户数据、IDE 文件或构建产物。

Definition of Done：

- 行为符合 OpenAPI；成功与失败路径都有测试。
- 写操作具备幂等保护；关键动作生成审计事件。
- UI 不依赖硬编码响应字段。
- PR 描述含截图/API 示例、测试证据和是否影响契约。
- 合并后另一位成员可按 README 从零启动。

## 11. MVP 验收指标

技术验收：

- 黄金路径 E2E 通过率 100%。
- 合成数据下，无重复审计事件、无非法状态跳转、无版本覆盖。
- 所有 API 响应通过 OpenAPI schema 校验。
- 新成员可在 15 分钟内本地启动。

业务演示指标（基于合成场景，不宣称生产收益）：

- 一条 instruction 可完整追溯至原始 model version。
- 收件、确认、审批、异常、生命周期和对账状态集中可见。
- 能自动识别至少三类问题：权重错误、逾期未确认、对账差异。
- 能展示 `publish-to-acknowledge`、未解决异常数、对账完成率三个运营指标。

## 12. 主要风险与控制

| 风险 | 控制 |
|---|---|
| 三人分别定义字段导致接口漂移 | OpenAPI 唯一来源、生成 client、契约 PR 双 review |
| MVP 变成交易/适当性系统 | 坚守 out-of-scope；只协调状态与证据 |
| 另类投资业务太复杂 | UI 只演示资本调用；接口保留其他事件类型；只使用一种币种 |
| 过早接外部系统 | 先用 adapter interface + synthetic fixtures |
| 审计日志可被业务更新覆盖 | audit table append-only，禁止 UPDATE/DELETE |
| Demo 临场失败 | 固定 seed、离线可跑、一键 reset、录制备份 |

## 13. Demo 完成定义

当一位演示者可以在 5 分钟内完成以下叙事，MVP 即可视为完成：发布模型版本 → 接收方确认并带例外批准 → 运营方登记资本调用 → 对账出现差异 → 审计员从差异一路追溯到原始发布记录；全程不切换数据库或手工修改状态。
