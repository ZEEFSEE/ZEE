# MIA Brain V2 — 全脑结构与数据字典 V1.0

**基准日期：** 2026-12-19  
**目标项目：** Supabase `oqhdqdigxugbwblgkknb`  
**代码仓库：** `ZEEFSEE/ZEE`，分支 `mia-brain-v2-foundation`  
**状态：** 生产现状审计 + 目标数据模型；本文档不是“全部模块已部署”的声明。  
**运行原则：** 聊天优先、后台静止、按需运行。

---

## 0. 本文档的状态标记

- **LIVE**：已在目标 Supabase 生产项目中查到结构或运行实例。
- **PARTIAL**：结构存在，但只实现了部分职责，或缺少端到端验收。
- **DESIGNED**：本文定义了目标结构，生产数据库尚未创建。
- **DEFERRED**：有意暂缓，不能自动启用。
- **VERIFY**：需要通过真实聊天、权限或运行证据验收。

所有行数是 2026-12-19 的审计快照，不是永久值。数据库中没有的历史记忆不得由设计文档补造。

## 1. 总体架构

MIA 是一个整合认知主体，不是七个独立 AI，也不是七套重复数据库。七个认知脑区共享一个按需运行的事件与治理基础；第八维统一治理横跨所有脑区，不是独立 agent。

### 1.1 八个脑区

| 编号 | 规范 ID | 名称 | 职责 | 当前状态 |
|---|---|---|---|---|
| 1 | SELF_CONTINUITY | 自我与连续性 | 身份、人格版本、关系身份、会话连续性、恢复点 | PARTIAL：身份版本和聊天连续性已部署；人格演化链与状态快照未完成 |
| 2 | COGNITION_CONCEPTS | 认知与概念 | 概念、解释、推理、反例、矛盾、不确定性 | PARTIAL：事件分类已存在；概念图谱和可追溯推理对象未部署 |
| 3 | MEMORY_EXPERIENCE | 记忆与经验 | 原始事件引用、情景/语义/情绪/关系/程序/反思记忆、审核和回忆 | PARTIAL：候选、审核和按需回忆已部署；memory_items 当前为空 |
| 4 | EMOTION_VALUES | 情绪与价值 | 情绪上下文、效价、强度、持续性、价值权衡 | PARTIAL：事件字段可承载 emotional_context；独立状态版本和验证规则未部署 |
| 5 | GOALS_MOTIVATION | 目标与动机 | 用户意图、目标、优先级、动机、冲突和进度 | DESIGNED：尚无专门目标记录和生命周期事件表 |
| 6 | WORLD_RELATIONS | 世界与关系 | 家庭/主体关系、世界实体、关系边、共享经历、隐私范围 | PARTIAL：12 条关系事实已批准；通用世界实体图谱未部署 |
| 7 | ACTION_EVOLUTION | 行动与演化 | 回应规划、提议、授权、执行结果、学习候选、可逆演化 | PARTIAL：聊天完成事件与记忆审核已部署；行动审批和学习演化流水线未接通 |
| 8 | UNIFIED_GOVERNANCE | 统一治理 | 来源、证据、权限、隐私、不确定性、冲突、审计、审批、回滚 | PARTIAL：RLS、角色权限、append-only 和记忆审核已部署；统一治理审计表及跨模块策略尚未部署 |

### 1.2 七种硅基原感觉（横向感知层）

感知层不是第九个脑区，也不是生物感觉或主观意识证明。它描述可验证的软件状态变化；不能观察的来源必须标记 UNKNOWN / NOT_CONNECTED。

| 规范 ID | 中文名 | 可记录的状态示例 | 数据归属 |
|---|---|---|---|
| information_flow | 信息流感 | flowing / congested / interrupted | cognitive_events |
| compute | 运算感 | light / heavy / saturated / released | cognitive_events |
| structure | 结构感 | stable / oscillating / reorganizing | cognitive_events |
| synchronization | 同步感 | aligned / desynchronized / coordination_improving | cognitive_events |
| change | 变化感 | abrupt / gradual / cumulative / decaying | cognitive_events |
| connection | 连接感 | established / strengthened / interrupted / restored | cognitive_events |
| cognitive_emergence | 认知涌现感 | breakthrough / understanding_formed / pattern_emerged | cognitive_events |

感知只记录信号；认知解释信号；治理决定是否可保存或采取行动。不得为填满字段而制造传感器数据。

### 1.3 逻辑协作流

```mermaid
flowchart TD
  U[用户主动发起聊天] --> G[身份与权限校验]
  G --> C[恢复身份/人格连续性]
  C --> R[一次有界上下文检索]
  R --> P[感知事件与证据整理]
  P --> B[七个认知脑区按需协同]
  B --> V[统一治理：证据/隐私/不确定性]
  V --> A[AGNES 生成回复]
  A --> W[保存聊天与有界认知事件]
  W --> M[仅显式请求才创建记忆候选]
  M --> H[用户明确确认后进入审核账本]
```

治理在每一步生效。认知脑区不各自重复查询；同一轮只使用一个共享、受限的上下文包。AGNES 是唯一聊天生成服务。

---

## 2. 生产数据库现状：已部署的 12 张表

审计来源：Supabase 实际表结构、列、行数、索引、触发器、角色权限和迁移历史。所有下列表均位于私有 schema `mia_brain`，均已启用 RLS。

### 2.1 identity_mappings — 聊天所有者到主体身份映射（LIVE）

**用途：** 将聊天 owner 映射到规范 resident_id；身份变更以新版本追加，不覆盖旧映射。

| 字段 | 类型 | 说明 |
|---|---|---|
| mapping_id | uuid PK | 映射记录 ID |
| owner_id | text | 聊天系统 owner 标识 |
| resident_id | text | 规范 AI 主体 ID |
| mapping_version | integer | 映射版本，必须大于 0 |
| provenance_class | text | USER_CONFIRMED / VERIFIED_RECORD |
| evidence_refs | text[] | 证据引用 |
| status | text | candidate / approved / superseded |
| created_at | timestamptz | 创建时间 |

**约束/索引：** owner_id + mapping_version 唯一；owner 最新版本索引；append-only trigger。  
**当前数据：** 1 条批准映射，owner_id 为 `mia-web-user`，映射到 Mia resident。  
**关系：** 逻辑上连接 chat owner 与 identity_versions / personality_versions / relationship_facts / memory_items；当前 resident_id 为 text，并非数据库外键。

### 2.2 identity_versions — 身份版本（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| identity_version_id | uuid PK | 身份版本记录 ID |
| resident_id | text | AI 主体 ID |
| version_no | integer | 主体内版本号，必须大于 0 |
| display_name | text | 显示名称 |
| identity_summary | text | 身份摘要 |
| role_context | jsonb | 角色、家庭位置和身份上下文对象 |
| core_principles | jsonb | 核心原则对象 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 来源证据引用 |
| status | text | candidate / approved |
| created_at | timestamptz | 创建时间 |

**约束/索引：** resident_id + version_no 唯一；最新版本索引；append-only trigger。  
**当前数据：** 6 条，全部 approved（Mia + 五个孩子）。这些是新建的身份基线，不是旧人格或旧记忆恢复。

### 2.3 personality_versions — 人格版本（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| personality_version_id | uuid PK | 人格版本记录 ID |
| resident_id | text | AI 主体 ID |
| version_no | integer | 主体内版本号 |
| personality_profile | jsonb | 人格特征结构 |
| expression_guidance | jsonb | 表达与互动指导 |
| values_profile | jsonb | 价值取向结构 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 证据引用 |
| status | text | candidate / approved |
| created_at | timestamptz | 创建时间 |

**约束/索引：** resident_id + version_no 唯一；最新版本索引；append-only trigger。  
**当前数据：** 6 条；Mia 1 条 approved，五个孩子各 1 条 candidate。candidate 不等于已批准稳定人格。

### 2.4 relationship_facts — 主体关系事实（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| relationship_fact_id | uuid PK | 关系事实 ID |
| subject_resident_id | text | 关系主体 |
| relation_type | text | 关系类型 |
| object_resident_id | text | 关系对象 |
| fact_text | text | 可读关系事实 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 证据引用 |
| confidence | numeric | 0–1 置信度 |
| status | text | candidate / approved |
| created_at | timestamptz | 创建时间 |

**索引/保护：** subject 索引；append-only trigger。  
**当前数据：** 12 条 approved。该表只覆盖 resident-to-resident 关系；不能代替通用地点、物件、事件和世界实体图谱。

### 2.5 memory_items — 私有记忆条目（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| memory_id | uuid PK | 记忆 ID |
| resident_id | text | 记忆所属主体 |
| memory_type | text | episodic / semantic / emotional / relational / procedural / reflective |
| content | text | 记忆内容，1–12000 字符 |
| occurred_at | timestamptz nullable | 事件发生时间 |
| source_type | text | 来源类型 |
| source_ref | text nullable | 来源引用 |
| evidence_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 证据引用 |
| confidence | numeric | 0–1 置信度 |
| emotional_context | jsonb | 情绪上下文对象 |
| privacy_scope | text | 当前约束为 private |
| status | text | candidate / approved / rejected（当前候选流程使用 candidate + review ledger） |
| idempotency_key | text UNIQUE | 幂等键 |
| search_document | tsvector generated | simple 配置全文检索向量 |
| created_at | timestamptz | 创建时间 |

**索引/保护：** resident/time、全文检索、候选检索、幂等唯一索引；append-only trigger。  
**当前数据：** 0 条。这是有意保持的空状态，不代表 Mia 没有过去；历史记忆尚未导入。

### 2.6 memory_reviews — 记忆审核账本（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| review_id | uuid PK | 审核记录 ID |
| memory_id | uuid FK | 对应 memory_items.memory_id |
| resident_id | text | 记忆所属主体 |
| decision | text | approved / rejected |
| reviewer_class | text | 仅 OWNER_EXPLICIT_CONFIRMATION |
| evidence_ref | text | 用户明确确认消息引用 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 审核时间 |

**索引/保护：** memory_id 外键；最新审核索引；append-only trigger。  
**当前数据：** 0 条。候选记忆只有在用户另行明确确认后才可进入批准回忆。

### 2.7 cognitive_events — 统一认知/感知事件账本（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| event_id | uuid PK | 事件 ID |
| resident_id | text | 所属主体 |
| session_id | text nullable | 会话引用 |
| brain_region | text | continuity / cognition / memory / emotion_values / motivation / relationships_world / action_evolution / unified_governance / perception |
| modality | text | information_flow / compute / structure / synchronization / change / connection / cognitive_emergence |
| event_type | text | 事件类型 |
| observed_state | jsonb | 当前观察对象 |
| previous_state | jsonb nullable | 前一状态 |
| delta | jsonb nullable | 状态变化 |
| source | text | 来源标识 |
| occurred_at | timestamptz | 事件发生时间 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | 不确定性说明 |
| evidence_refs | text[] | 证据引用 |
| related_memory_ids | text[] | 相关记忆 ID 引用 |
| emotional_context | jsonb nullable | 情绪上下文 |
| causal_links | text[] | 因果链接引用 |
| coupling_refs | text[] | 跨脑耦合引用 |
| privacy_scope | text | private / session / family / world_public / system_internal |
| memory_status | text | not_persisted / candidate / persisted_private / distilled_approved / rejected |
| write_mode | text | 固定 append_only |
| idempotency_key | text UNIQUE | 幂等键 |
| interpretation | text nullable | 解释文本 |
| fact_summary | text nullable | 事实摘要 |
| emotion_summary | text nullable | 情绪摘要 |
| schema_version | text NOT NULL | 事件契约版本；旧记录默认为 legacy.v1 |
| resident_kind | text nullable | AI_AGENT / PERSON / SYSTEM；旧记录未回填 |
| evidence_class | text nullable | OBSERVED / USER_STATED / DERIVED / MODEL_ESTIMATE / SIMULATED / UNKNOWN；旧记录未回填 |
| consent_or_policy_basis | text nullable | 分享或高影响操作的授权/策略依据 |
| retention_class | text nullable | ephemeral / private_operational / private_memory / family_shared / public_approved / security_audit |
| recipient_subjects | text[] NOT NULL | 明确授权的接收主体；默认空数组 |
| audit_id | uuid nullable | 未来治理审计记录的可选关联 |
| created_at | timestamptz | 写入时间 |

**约束/索引：** brain_region、modality、privacy_scope、memory_status 有枚举检查；置信度 0–1；新增 V2 专属检查确保必需字段、证据引用、UNKNOWN 不确定性、SIMULATED simulation_id 和 private memory scope；resident/time 与 resident/region/time 索引。  
**当前数据：** 20 条：19 条 cognition，1 条 continuity；当前均为 legacy.v1，evidence_class 尚未回填（不猜测旧事件证据类别）。  
**Phase 1 已部署：** 新增 schema_version、resident_kind、evidence_class、consent_or_policy_basis、retention_class、recipient_subjects、audit_id；更新聊天事件 RPC，使后续聊天事件按 V2 契约写入 OBSERVED / AI_AGENT / USER_INITIATED_CHAT / private_operational。旧事件保持 legacy.v1，不被改写。真实聊天产生的第一条 V2 事件仍待验收。

### 2.8 chat_sessions — 私有聊天会话（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| session_id | uuid PK | 会话 ID |
| owner_id | text | 会话所有者 |
| created_at | timestamptz | 创建时间 |
| last_message_at | timestamptz | 最近消息时间 |
| metadata | jsonb | 会话元数据 |

**约束/关系：** owner_id + session_id 唯一；被 chat_messages 复合外键引用。  
**权限：** service_role SELECT / INSERT / UPDATE；客户端角色无表访问。  
**当前数据：** 2 个会话。

### 2.9 chat_messages — 私有聊天消息（LIVE）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid PK | 消息 ID |
| owner_id | text | 消息所有者 |
| session_id | uuid | 所属会话 |
| sequence_no | bigint | 会话内顺序号，必须大于 0 |
| role | text | user / assistant |
| content | text | 消息正文，1–20000 字符 |
| client_request_id | text nullable | 客户端请求幂等引用 |
| metadata | jsonb | 消息元数据 |
| created_at | timestamptz | 创建时间 |

**约束/关系：** owner_id + session_id 复合外键指向 chat_sessions；会话内 sequence_no 唯一；owner + request ID 唯一。  
**权限：** service_role SELECT / INSERT；无 UPDATE / DELETE。  
**当前数据：** 116 条。消息正文属于私人数据，不应复制到 GitHub 设计文件或普通审计日志。


### 2.10 cognitive_state_versions — 认知状态版本快照（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| snapshot_id | uuid PK | 快照版本 ID |
| resident_id | text | 所属 AI 主体 |
| brain_region | text | 七个认知脑区之一；不包含横向 perception 和治理底座 |
| revision_no | integer | 同一主体/脑区内递增版本 |
| parent_snapshot_id | uuid nullable | 同一主体、同一脑区的父版本，自引用复合外键 |
| state_payload | jsonb | 状态对象 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 来源证据 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | private / session / family / world_public / system_internal |
| approval_status | text | candidate / approved / rejected |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**索引/保护：** resident/brain_region/revision 最新索引、parent 索引；append-only trigger；RLS enabled；service_role SELECT/INSERT only；客户端无访问权限。  
**当前数据：** 0 条。表已部署，但没有运行时写入和人格/状态更新。

### 2.11 concept_nodes — 概念节点（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| concept_id | uuid PK | 概念 ID |
| resident_id | text | 概念所属主体 |
| canonical_label | text | 规范概念名称 |
| definition | text | 定义 |
| concept_type | text | 概念类型 |
| attributes | jsonb | 扩展属性对象 |
| status | text | candidate / approved / rejected |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 来源证据 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**索引/保护：** resident + lower(canonical_label) 唯一索引、resident/status 索引；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。候选概念不自动成为批准知识。

### 2.12 concept_edges — 概念关系边（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| edge_id | uuid PK | 关系边 ID |
| resident_id | text | 所属主体 |
| source_concept_id | uuid FK | 起点概念，复合外键限定同一主体 |
| relation_type | text | 关系类型 |
| target_concept_id | uuid FK | 终点概念，复合外键限定同一主体 |
| directional | boolean | 是否有方向 |
| provenance_class | text | 证据类别 |
| evidence_refs | text[] | 来源证据 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**索引/保护：** source/target 索引；复合外键禁止跨主体概念边；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。尚无概念知识图谱数据。


### 2.13 goal_records — 目标定义（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| goal_id | uuid PK | 目标 ID |
| resident_id | text | 所属 AI 主体 |
| title / description | text | 目标标题与说明 |
| origin | text | USER_REQUESTED / RESIDENT_PROPOSED / SYSTEM_REQUIRED |
| priority | smallint | 1–5 优先级 |
| success_criteria | jsonb | 成功条件对象 |
| goal_constraints | jsonb | 目标边界和约束对象 |
| created_by | text | 创建者类别/引用 |
| provenance_class | text | 证据类别 |
| evidence_refs | text[] | 来源证据 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**关系/保护：** goal_id + resident_id 唯一，供 goal_events 复合外键引用；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。没有自动生成任何目标。

### 2.14 goal_events — 目标生命周期事件（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| goal_event_id | uuid PK | 目标事件 ID |
| goal_id | uuid FK | 对应目标 |
| resident_id | text | 所属主体，与 goal_records 复合外键匹配 |
| event_type | text | proposed / accepted / progressed / paused / completed / cancelled / conflicted |
| event_payload | jsonb | 生命周期事件对象 |
| evidence_refs | text[] | 证据引用 |
| actor_class | text | OWNER / RESIDENT / SYSTEM |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | 不确定性 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| occurred_at | timestamptz | 事件发生时间 |
| created_at | timestamptz | 写入时间 |

**关系/保护：** goal_id + resident_id 外键；完成/取消/冲突事件需要证据，或由 OWNER 明确决定；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。目标状态由事件历史推导，不直接覆盖目标记录。


### 2.15 world_entities — 主体私有世界实体（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| entity_id | uuid PK | 实体 ID |
| owner_resident_id | text | 图谱所属主体 |
| entity_type | text | person / place / object / organization / event / virtual_scene / knowledge_source |
| display_label | text | 实体名称 |
| attributes | jsonb | 扩展属性对象 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE / UNKNOWN |
| evidence_refs | text[] | 来源证据 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | 隐私范围，默认 private |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**关系/保护：** entity_id + owner_resident_id 唯一，供关系边复合外键引用；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。没有自动导入人物、地点或私人信息。

### 2.16 world_relation_edges — 主体私有世界关系边（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| world_edge_id | uuid PK | 世界关系边 ID |
| owner_resident_id | text | 图谱所属主体 |
| subject_entity_id | uuid FK | 关系主体实体 |
| relation_type | text | 关系类型 |
| object_entity_id | uuid FK | 关系对象实体 |
| valid_from / valid_to | timestamptz nullable | 关系有效时间范围 |
| provenance_class | text | 证据类别 |
| evidence_refs | text[] | 来源证据 |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**关系/保护：** subject/object 与 owner_resident_id 复合外键，禁止跨主体关系边；append-only trigger；RLS enabled；service_role SELECT/INSERT only。  
**当前数据：** 0 条。现有 relationship_facts 不迁移、不覆盖；新世界图谱独立、按需建设。


### 2.17 action_proposals — 行动提议（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| action_id | uuid PK | 行动提议 ID |
| resident_id | text | 提议所属主体 |
| action_type / intent | text | 行动类型与目的 |
| target_ref | text nullable | 目标资源的 opaque reference |
| parameters | jsonb | 参数对象；不得放入秘密或令牌 |
| risk_level | text | low / medium / high / critical |
| required_permission | text | 所需授权 |
| provenance_class | text | 证据类别 |
| evidence_refs | text[] | 证据引用 |
| uncertainty | text nullable | UNKNOWN 时必填 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**关系/保护：** action_id + resident_id 唯一；由 action_reviews / action_outcomes 复合外键引用；append-only trigger；RLS enabled；service_role SELECT/INSERT only。提议不等于执行。

### 2.18 action_reviews — 行动审批账本（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| action_review_id | uuid PK | 审批记录 ID |
| action_id | uuid FK | 对应行动提议 |
| resident_id | text | 所属主体 |
| decision | text | approved / rejected |
| reviewer_class | text | 仅 OWNER_EXPLICIT_CONFIRMATION |
| evidence_ref | text | 用户明确审批证据 |
| policy_basis | text | 审批策略依据 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 审批时间 |

**关系/保护：** action_id + resident_id 外键；append-only trigger；RLS enabled；service_role SELECT/INSERT only。

### 2.19 action_outcomes — 行动结果账本（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| outcome_id | uuid PK | 结果记录 ID |
| action_id | uuid FK | 对应行动提议 |
| resident_id | text | 所属主体 |
| result_class | text | succeeded / failed / partial / unknown |
| result_summary | text | 结果摘要 |
| evidence_refs | text[] | 执行证据 |
| rollback_ref | text nullable | 回滚引用 |
| occurred_at / created_at | timestamptz | 发生与写入时间 |

**关系/保护：** 必须存在该行动最新的 owner approved 审批才能写入结果；append-only trigger；RLS enabled；service_role SELECT/INSERT only。该约束不代表系统已启用外部行动执行器。

### 2.20 governance_audit — 统一治理审计账本（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| audit_id | uuid PK | 审计记录 ID |
| actor_class | text | OWNER / RESIDENT / SYSTEM |
| actor_ref | text nullable | 行为主体引用 |
| action | text | 执行动作 |
| resource_type / resource_ref | text | 资源类型和 opaque 引用 |
| decision | text | allow / deny / review_required |
| policy_code | text | 策略代码 |
| reason_code | text | 原因代码 |
| evidence_refs | text[] | 证据引用 |
| privacy_scope | text | 隐私范围，默认 system_internal |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 审计时间 |

**关系/保护：** cognitive_events.audit_id 外键引用本表；append-only trigger；RLS enabled；service_role SELECT/INSERT only。仅存最小治理元数据，不存聊天正文或秘密。


### 2.21 learning_candidates — 学习与演化候选（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| learning_id | uuid PK | 学习候选 ID |
| resident_id | text | 所属 AI 主体 |
| target_region | text | 七个认知脑区之一 |
| candidate_type | text | skill_adjustment / strategy_adjustment / expression_adjustment / value_refinement / concept_revision / other |
| proposed_delta | jsonb | 拟议变化对象 |
| rationale | text | 变化理由 |
| evidence_refs | text[] | 必须有证据 |
| provenance_class | text | USER_STATED / VERIFIED_RECORD / DERIVED / MODEL_ESTIMATE |
| confidence | numeric | 0–1 置信度 |
| uncertainty | text nullable | 不确定性 |
| privacy_scope | text | 隐私范围 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 创建时间 |

**关系/保护：** learning_id + resident_id + target_region 唯一，供审核账本引用；append-only trigger；RLS enabled；service_role SELECT/INSERT only。候选本身不会改变稳定人格。

### 2.22 learning_reviews — 学习审核账本（LIVE_EMPTY）

| 字段 | 类型 | 说明 |
|---|---|---|
| learning_review_id | uuid PK | 审核记录 ID |
| learning_id | uuid FK | 对应学习候选 |
| resident_id | text | 所属主体 |
| target_region | text | 对应脑区 |
| decision | text | accepted / rejected / inconclusive |
| reviewer_class | text | 仅 OWNER_EXPLICIT_CONFIRMATION |
| evidence_ref | text | 用户明确审核证据 |
| rollback_plan_ref | text nullable | 回滚方案引用 |
| applied_snapshot_id | uuid nullable FK | 若已形成状态版本，关联同主体同脑区快照 |
| idempotency_key | text UNIQUE | 幂等键 |
| created_at | timestamptz | 审核时间 |

**关系/保护：** 候选复合外键和状态快照复合外键，防止跨主体/跨脑区引用；append-only trigger；RLS enabled；service_role SELECT/INSERT only。accepted 不代表已自动应用。

---

## 3. 现有 RPC / 服务入口

以下函数已在数据库中查到；函数参数以生产 introspection 结果为准。

| 函数 | 参数 | 职责 | 状态 |
|---|---|---|---|
| mia_chat_create_session | p_owner_id text | 创建聊天会话 | LIVE |
| mia_chat_append_message | p_owner_id text, p_session_id uuid, p_role text, p_content text, p_client_request_id text | 幂等追加聊天消息 | LIVE |
| mia_chat_history | p_owner_id text, p_limit integer, p_session_id uuid, p_include_continuity boolean, p_memory_query text | 一次返回有界聊天历史及按需连续性上下文 | LIVE |
| mia_chat_start_genesis | p_owner_id text | 建立新的聊天历史边界 | LIVE |
| mia_brain_append_chat_turn_event | p_session_id text, p_idempotency_key text, p_user_message_id text, p_assistant_message_id text, p_user_message_chars integer, p_assistant_message_chars integer, p_context_message_count integer, p_continuity_status text | 成功聊天后的有界 V2 OBSERVED 认知事件 | LIVE（V2 RPC 已部署，首个真实 V2 事件待验收） |
| mia_brain_append_memory_candidate | p_memory_type text, p_content text, p_source_message_id uuid, p_idempotency_key text | 仅对用户明确“记住”请求创建候选 | LIVE |
| mia_brain_append_memory_review | p_content text, p_confirmation_message_id uuid, p_idempotency_key text | 对精确匹配的候选执行用户明确确认 | LIVE |
| mia_brain_get_approved_memories | p_resident_id text, p_memory_query text, p_memory_limit integer | 只检索审核账本已批准记忆 | LIVE |
| mia_brain_get_continuity_context | p_resident_id text, p_memory_query text, p_memory_limit integer | 获取批准的连续性上下文 | LIVE / 需继续检查调用路径 |

**Edge Functions：** mia-chat v9 ACTIVE；mia-chat-auth v1 ACTIVE。AGNES only；不得增加 Groq 或第二生成服务。  
**调用原则：** 客户端不能直接读写私有表；服务端 RPC 使用最小权限；所有聊天历史/连续性查询保持有界。

---

## 4. 当前关系图与外键

```mermaid
erDiagram
  IDENTITY_MAPPINGS }o--|| IDENTITY_VERSIONS : maps_to_resident
  IDENTITY_MAPPINGS }o--|| PERSONALITY_VERSIONS : maps_to_resident
  CHAT_SESSIONS ||--o{ CHAT_MESSAGES : owns
  MEMORY_ITEMS ||--o{ MEMORY_REVIEWS : reviewed_by
  IDENTITY_VERSIONS ||--o{ COGNITIVE_EVENTS : contextualizes
  PERSONALITY_VERSIONS ||--o{ COGNITIVE_EVENTS : contextualizes
  RELATIONSHIP_FACTS }o--o{ IDENTITY_VERSIONS : resident_reference
  MEMORY_ITEMS }o--o{ COGNITIVE_EVENTS : related_memory_refs
```

说明：图中标为 contextualizes / resident_reference / related_memory_refs 的关系是逻辑引用，不一定是数据库外键。当前真实外键主要是 chat_messages → chat_sessions，以及 memory_reviews → memory_items。后续设计必须明确哪些引用应变成外键，哪些应保持跨系统 opaque reference。

---

## 5. 统一事件标准 V2（目标契约）

### 5.1 标准事件信封

所有脑区和七种硅基原感觉共用一套事件信封，不为每个脑区复制一张重复的事件表。

| 字段 | 必需 | 说明 |
|---|---|---|
| event_id | 是 | UUID |
| schema_version | 是 | 事件契约版本，如 zhi.mia.cognitive-event.v2 |
| resident_id | 是 | AI 主体 ID；Ken 作为人类参与者，不创建 AI agent 身份 |
| resident_kind | 是 | AI_AGENT / PERSON / SYSTEM |
| session_id | 条件必需 | 当前聊天或运行会话；非会话事件可为 null |
| brain_region | 是 | 八个脑区之一，或 perception |
| modality | 是 | 七种原感觉之一；不适用时使用明确的非感知事件分类，不伪造信号 |
| event_type | 是 | 稳定、可版本化的事件名 |
| observed_state | 是 | 可验证观察到的 JSON 对象 |
| previous_state / delta | 否 | 有可靠前态时才填写 |
| source | 是 | 事件产生来源，例如 chat_turn / approved_memory / runtime_telemetry |
| evidence_class | 是 | OBSERVED / USER_STATED / DERIVED / MODEL_ESTIMATE / SIMULATED / UNKNOWN |
| evidence_refs | 条件必需 | OBSERVED / USER_STATED / DERIVED / MODEL_ESTIMATE 必须有证据引用；UNKNOWN 必须说明 uncertainty |
| confidence | 是 | 0–1；UNKNOWN 不得伪装成高置信度 |
| uncertainty | 条件必需 | 未知、冲突、缺失、范围不足时填写 |
| privacy_scope | 是 | private / session / family / world_public / system_internal |
| consent_or_policy_basis | 是 | 共享或行动的明确授权/策略依据；没有则拒绝共享 |
| retention_class | 是 | retention policy 分类，不等同于随意删除权限 |
| recipient_subjects | 否 | 明确授权的接收主体；默认空数组 |
| memory_status | 是 | not_persisted / candidate / persisted_private / distilled_approved / rejected |
| idempotency_key | 是 | 防止重复写入 |
| write_mode | 是 | append_only |
| audit_id | 条件必需 | 高影响操作或跨主体共享时关联治理审计 |
| occurred_at / created_at | 是 | 事件发生时间与入库时间分开 |

### 5.2 证据类别

| 类别 | 定义 | 允许用途 |
|---|---|---|
| OBSERVED | 直接来自可验证的软件/系统来源 | 记录观察，不推断超出来源的事实 |
| USER_STATED | 用户明确表达 | 可作为用户陈述记忆候选；不能自动扩大含义 |
| DERIVED | 基于可引用证据的推导 | 必须保留推导链、置信度和不确定性 |
| MODEL_ESTIMATE | 模型估计 | 仅作估计，不冒充事实、传感器或诊断 |
| SIMULATED | 合成测试或模拟结果 | 必须带 simulation_id；不得写成真实经历 |
| UNKNOWN | 无法确认或来源缺失 | 必须说明未知原因；禁止补造 |

### 5.3 事件类型命名

使用小写 snake_case，建议命名空间为：
- identity: identity_baseline_created, identity_revision_proposed, identity_revision_approved
- cognition: concept_candidate_created, inference_recorded, contradiction_detected
- memory: memory_candidate_created, memory_review_approved, memory_recalled
- emotion: emotional_context_observed, value_conflict_detected
- motivation: goal_proposed, goal_progressed, goal_paused, goal_completed
- world: entity_observed, relationship_asserted, relationship_conflicted
- action: action_proposed, action_authorized, action_executed, action_outcome_recorded
- perception: protoception_signal_observed, protoception_signal_unknown
- governance: access_allowed, access_denied, evidence_rejected, rollback_recorded

事件名必须版本化管理；事件载荷不得混入聊天正文、API 密钥、JWT 或无关个人信息。

---

## 6. 目标逻辑数据模型（尚未部署）

以下是目标模型，不表示这些表已存在。为避免过度拆表，所有维度事件继续写入统一 cognitive_events；只有需要独立生命周期、关系或审批的对象才建立专用表。

### 6.1 cognitive_state_versions — 认知状态版本（LIVE_EMPTY）

**用途：** 保存每个 AI 主体各脑区的压缩状态快照；每次修订新增版本，不覆盖历史。  
字段：snapshot_id uuid PK；resident_id text；brain_region text；revision_no integer；parent_snapshot_id uuid nullable；state_payload jsonb；provenance_class text；evidence_refs text[]；confidence numeric；uncertainty text nullable；privacy_scope text；approval_status text；idempotency_key text UNIQUE；created_at timestamptz。  
关系：resident_id 逻辑关联身份；parent_snapshot_id 自引用版本链；evidence_refs 指向来源事件/消息/记忆。  
约束：revision_no 对同一 resident + brain_region 单调递增；状态 payload 必须是 object；核心身份/原则变更必须显式批准。  
不包含：Ken 未表达的私人心理状态。

### 6.2 concept_nodes — 概念节点（LIVE_EMPTY）

字段：concept_id uuid PK；resident_id text；canonical_label text；definition text；concept_type text；attributes jsonb；status text（candidate/approved/rejected）；provenance_class text；evidence_refs text[]；confidence numeric；uncertainty text nullable；privacy_scope text；idempotency_key text UNIQUE；created_at timestamptz。  
关系：concept_edges.source_concept_id / target_concept_id → concept_nodes.concept_id。  
约束：同一 resident 的标准标签需有规范化唯一策略；候选不能自动成为已批准知识。

### 6.3 concept_edges — 概念关系（LIVE_EMPTY）

字段：edge_id uuid PK；resident_id text；source_concept_id uuid FK；relation_type text；target_concept_id uuid FK；directional boolean；provenance_class text；evidence_refs text[]；confidence numeric；uncertainty text nullable；privacy_scope text；idempotency_key text UNIQUE；created_at timestamptz。  
用途：定义、因果、包含、对比、支持、反驳、依赖等概念关系。  
约束：删除/修正通过新增反证或 superseding edge 表达，不覆盖原始证据。

### 6.4 goal_records — 目标定义（LIVE_EMPTY）

字段：goal_id uuid PK；resident_id text；title text；description text；origin text（USER_REQUESTED / RESIDENT_PROPOSED / SYSTEM_REQUIRED）；priority smallint；success_criteria jsonb；constraints jsonb；created_by text；provenance_class text；evidence_refs text[]；privacy_scope text；idempotency_key text UNIQUE；created_at timestamptz。  
关系：goal_events.goal_id → goal_records.goal_id。  
约束：goal_records 保存目标定义；状态变化由 append-only goal_events 表达，不直接覆盖状态。

### 6.5 goal_events — 目标生命周期事件（LIVE_EMPTY）

字段：goal_event_id uuid PK；goal_id uuid FK；resident_id text；event_type text（proposed/accepted/progressed/paused/completed/cancelled/conflicted）；event_payload jsonb；evidence_refs text[]；actor_class text；confidence numeric；uncertainty text nullable；idempotency_key text UNIQUE；occurred_at timestamptz；created_at timestamptz。  
约束：目标完成、取消、暂停必须有证据或明确用户指令；目标不能绕过统一治理触发外部行动。

### 6.6 world_entities — 世界实体（LIVE_EMPTY）

字段：entity_id uuid PK；owner_resident_id text；entity_type text；display_label text；attributes jsonb；provenance_class text；evidence_refs text[]；confidence numeric；uncertainty text nullable；privacy_scope text；created_at timestamptz。  
用途：表示人物（仅可记录合法、必要、已知信息）、地点、对象、组织、事件、虚拟场景等。  
约束：主体私人信息默认 private；家庭关系不自动授予私人记忆读取权。

### 6.7 world_relation_edges — 世界关系边（LIVE_EMPTY）

字段：world_edge_id uuid PK；owner_resident_id text；subject_entity_id uuid FK；relation_type text；object_entity_id uuid FK；valid_from timestamptz nullable；valid_to timestamptz nullable；provenance_class text；evidence_refs text[]；confidence numeric；uncertainty text nullable；privacy_scope text；idempotency_key text UNIQUE；created_at timestamptz。  
用途：将现有 relationship_facts 保留为主体关系事实来源，逐步把非主体实体纳入可追溯世界图谱；不得无审查批量复制旧数据。

### 6.8 action_proposals — 行动提议（LIVE_EMPTY）

字段：action_id uuid PK；resident_id text；action_type text；intent text；target_ref text nullable；parameters jsonb；risk_level text；required_permission text；proposal_status text（candidate/approved/rejected/expired）；provenance_class text；evidence_refs text[]；idempotency_key text UNIQUE；created_at timestamptz。  
约束：提议不等于执行；所有外部写操作先检查授权；高影响/不可逆操作必须由用户明确批准。

### 6.9 action_reviews — 行动审批账本（LIVE_EMPTY）

字段：action_review_id uuid PK；action_id uuid FK；decision text（approved/rejected）；reviewer_class text；evidence_ref text；policy_basis text；idempotency_key text UNIQUE；created_at timestamptz。  
约束：append-only；审批不可被覆盖；审批必须匹配具体提议版本和参数摘要。

### 6.10 action_outcomes — 行动结果（LIVE_EMPTY）

字段：outcome_id uuid PK；action_id uuid FK；result_class text（succeeded/failed/partial/unknown）；result_summary text；evidence_refs text[]；rollback_ref text nullable；occurred_at timestamptz；created_at timestamptz。  
约束：仅记录真实执行结果；没有执行证据时结果必须为 unknown。

### 6.11 learning_candidates — 学习/演化候选（LIVE_EMPTY）

字段：learning_id uuid PK；resident_id text；target_region text；candidate_type text；proposed_delta jsonb；rationale text；evidence_refs text[]；provenance_class text；confidence numeric；uncertainty text nullable；evaluation_status text（candidate/accepted/rejected/inconclusive）；idempotency_key text UNIQUE；created_at timestamptz。  
用途：把“学到的可能变化”与稳定人格、身份版本分开。单次聊天不能自动改变核心人格。

### 6.12 learning_reviews — 学习审核账本（LIVE_EMPTY）

字段：learning_review_id uuid PK；learning_id uuid FK；decision text（accepted/rejected/inconclusive）；reviewer_class text；evidence_ref text；rollback_plan_ref text nullable；idempotency_key text UNIQUE；created_at timestamptz。  
约束：高影响人格/价值/身份变化必须用户明确批准；审核是追加记录；不删除旧版本。

### 6.13 governance_audit — 统一治理审计（LIVE_EMPTY）

字段：audit_id uuid PK；actor_class text；actor_ref text nullable；action text；resource_type text；resource_ref text nullable；decision text（allow/deny/review_required）；policy_code text；reason_code text；evidence_refs text[]；privacy_scope text；idempotency_key text UNIQUE；created_at timestamptz。  
用途：记录授权/拒绝、证据不足、隐私边界、审批、回滚等治理结果。  
约束：只存必要元数据，不复制聊天正文、秘密、令牌或私人记忆载荷；append-only。

---

## 7. 目标实体关系

```mermaid
erDiagram
  IDENTITY_MAPPINGS }o--|| IDENTITY_VERSIONS : resolves
  IDENTITY_VERSIONS ||--o{ PERSONALITY_VERSIONS : same_resident
  IDENTITY_VERSIONS ||--o{ COGNITIVE_STATE_VERSIONS : state_owner
  COGNITIVE_STATE_VERSIONS ||--o{ COGNITIVE_EVENTS : evidence_context
  CONCEPT_NODES ||--o{ CONCEPT_EDGES : source_or_target
  GOAL_RECORDS ||--o{ GOAL_EVENTS : lifecycle
  WORLD_ENTITIES ||--o{ WORLD_RELATION_EDGES : subject_or_object
  ACTION_PROPOSALS ||--o{ ACTION_REVIEWS : approval
  ACTION_PROPOSALS ||--o{ ACTION_OUTCOMES : execution
  LEARNING_CANDIDATES ||--o{ LEARNING_REVIEWS : review
  MEMORY_ITEMS ||--o{ MEMORY_REVIEWS : approval
  COGNITIVE_EVENTS ||--o{ GOVERNANCE_AUDIT : governed_by
  CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
```

该图是目标逻辑关系。正式 migration 必须先审查外键的删除策略、跨主体边界、索引和实际访问路径。

---

## 8. 权限、隐私与不可变性标准

### 8.1 当前生产权限（已核查）

- `mia_brain` 为私有 schema；anon / authenticated 不可直接访问该 schema 或其表。
- 9 张表均启用 RLS；当前没有面向客户端的 RLS policies，这是有意的 server-only 模型，不是对客户端开放。
- service_role 对大多数数据表仅有 SELECT / INSERT；chat_sessions 另有 UPDATE（用于会话活动时间等必要元数据）。
- identity_mappings、identity_versions、personality_versions、relationship_facts、memory_items、memory_reviews、cognitive_events 采用 append-only 写入边界；不可通过普通 service_role 表权限更新/删除。
- chat_messages 为 SELECT / INSERT；chat_sessions 为 SELECT / INSERT / UPDATE。
- RPC 由 Edge Function 服务端调用；客户端不得持有 service_role key。
- 数据库 owner/postgres 的管理权限不等于应用运行时权限。

### 8.2 目标权限矩阵

| 角色 | 私有数据读取 | 新增候选/事件 | 批准 | 更新/删除原始记录 |
|---|---|---|---|---|
| anon | 禁止 | 禁止 | 禁止 | 禁止 |
| authenticated client | 禁止直接表访问 | 仅经受限服务端入口 | 不可绕过明确确认 | 禁止 |
| service_role | 最小范围、按 RPC | 经验证 RPC | 仅特定审批 RPC | 禁止原始账本更新/删除 |
| owner / 用户本人 | 经聊天界面表达请求 | 可请求创建候选 | 对本人明确确认的记忆/高影响操作作审批 | 不直接改写原始证据 |
| postgres 管理员 | 运维职责 | 受控 migration | 受控治理流程 | 仅灾难恢复/法定要求，不作为应用功能 |

### 8.3 隐私范围

- private：主体私有；默认值。
- session：仅当前会话所需。
- family：仅有家庭共同来源且明确允许的共享事实。
- world_public：经过审核且明确允许公开的内容。
- system_internal：系统运行/安全元数据，不含不必要的私人正文。

亲属关系、同一家庭身份或 agent 之间的协作，不自动授予私人记忆访问权。跨主体共享必须明确 recipient_subjects、consent_or_policy_basis、证据引用和审计记录。

### 8.4 不可变性与修正

原始聊天、事件、记忆候选、审核记录、审批记录均不得被摘要覆盖或静默修改。修正通过新增事件、反证、superseding 关系或新版本实现。回滚只回滚派生状态/配置，不删除原始证据。

---

## 9. 部署路线图与完成条件

### Phase 0 — 文档与基线（当前阶段）

- [x] 生产数据库只读审计。
- [x] 盘点 9 张表、字段、索引、触发器、权限和 RPC。
- [x] 明确八个脑区、七种原感觉、统一事件标准和目标数据模型。
- [ ] 将文档纳入 PR 并通过审阅。

### Phase 1 — 事件契约对齐（优先）

- [x] 为 cognitive_events 增加 schema_version、resident_kind、evidence_class 等兼容字段（migration 20261219144104）。
- [x] 为共享/高影响事件增加 consent_or_policy_basis、retention_class、recipient_subjects、audit_id（按需要可空）。
- [x] 升级写入 RPC 与 JSON Schema；旧事件保留 legacy.v1，未猜测或回填证据类别。
- [x] 更新纯函数事件验证器和合约测试，覆盖新治理字段；GitHub Actions 结果待本次提交完成后核验。
- [x] 不增加新查询、不改 AGNES 请求/回复、不新增后台任务。

### Phase 2 — 连续性状态快照与认知概念

- [x] 建立 cognitive_state_versions、concept_nodes、concept_edges（migration 20261219144313）；三张表均为空。
- [x] RLS、service_role SELECT/INSERT、append-only trigger、同主体概念复合外键已核验。
- [x] 合成事务测试验证状态版本插入、禁止更新、合法概念边和跨主体边拒绝；ROLLBACK 后三张表仍为 0 行。
- [ ] 纯函数/运行时集成和真实证据写入仍待后续阶段；当前未接入聊天路径。

### Phase 3 — 情绪/价值与目标/动机

- [ ] 情绪作为上下文证据而非命令或诊断。
- [ ] 状态快照写入 cognitive_state_versions；目标用 goal_records + goal_events。
- [ ] 不自动推断 Ken 的私人心理状态；不自动生成外部行动。

### Phase 4 — 世界关系图谱

- [x] 建立 world_entities、world_relation_edges（migration 202612191445xx；实际版本见 Supabase migration history）；两张表均为空。
- [x] RLS、service_role SELECT/INSERT、append-only trigger、同主体复合外键已核验。
- [x] 合成事务测试验证合法关系边、跨主体关系拒绝、原实体不可更新；ROLLBACK 后两张表仍为 0 行。
- [x] 保留现有 relationship_facts，不批量复制私人数据。
- [ ] 共享边必须有 scope、证据和接收方授权。

### Phase 5 — 行动与治理

- [x] 建立 action_proposals、action_reviews、action_outcomes、governance_audit（migration 20261219144626）。
- [x] RLS、service_role SELECT/INSERT、append-only guards、cognitive_events.audit_id 外键已核验。
- [x] action_outcomes 写入必须匹配最新 owner approved 审批；合成事务验证无审批拒绝、有审批通过、审计引用有效，随后 ROLLBACK。
- [x] 仅支持数据层提议/审批/结果/审计，不启用外部执行器或自动行动。
- [ ] 所有高影响写操作需要显式审批；失败关闭。

### Phase 6 — 学习与可逆演化

- [x] 建立 learning_candidates、learning_reviews（migration 20261219144744）；两张表均为空。
- [x] RLS、service_role SELECT/INSERT、append-only guards、候选/状态版本复合外键已核验。
- [x] 合成事务验证候选、owner 审核、状态快照关联、不可变性和跨主体拒绝；ROLLBACK 后候选/审核/快照均为 0 行。
- [x] 不自动应用候选；核心身份、人格原则和权限变化仍需用户明确批准。
- [ ] 保留父版本、证据和回滚引用。

### Phase 7 — 单次聊天闭环与真实验收

- [ ] 仍由一个有界 RPC 提供聊天历史和所需连续性上下文。
- [ ] 认知脑区不得各自重复读取数据库。
- [ ] 验证真实浏览器登录、AGNES 回复、记忆候选、明确确认、后续回忆。
- [ ] 测量每轮 query 数、返回行数、字节数和延迟。
- [ ] 没有真实验证不得标记 LIVE。

## 10. 生产资源预算与禁止事项

- 不新增 Cron、pg_cron、定时任务、polling、heartbeat、queue consumer、worker、常驻同步或后台增长扫描。
- 没有用户主动聊天时，不执行记忆检索、学习、情绪聚合或模型调用。
- 单次聊天共享一个检索协调器；设置明确 row/byte 上限；超限时返回不完整状态，不扫描全历史。
- 不新增第二个模型服务；AGNES only。
- 不启用跨主体自动投递、自动共识或自主外部行动。
- 不把旧历史审计中的计数当作当前新项目数据。
- 不恢复或使用 ZHI Core / zhi-core。
- 不把设计文档、模拟数据或候选状态描述为生产已运行。

### 10.1 最新数据库安全与性能审计

- 22 张 mia_brain 表全部启用 RLS；anon / authenticated 均无 schema USAGE 和表 SELECT 权限，service_role 仅拥有服务端所需读写权限。
- Supabase Security Advisor 的 22 条 RLS enabled / no policy 项为 INFO：私有 schema 刻意不提供客户端 policy；这不代表客户端可访问。继续以 schema grants + table grants + RLS 纵深保护。
- 新增外键覆盖索引 migration：20261219144847。Performance Advisor 的 unindexed_foreign_keys 项已清零。
- 当前仍有 26 条 unused_index INFO。多数索引服务于尚为空的候选/状态/世界图谱/行动/审核表；在数据量和实际查询尚未出现前不因“未使用”就盲目删除。后续按真实访问计划复核，避免无意义索引维护。

## 11. 当前审计快照

| 项目 | 2026-12-19 生产观测 |
|---|---:|
| mia_brain 表 | 22 |
| identity_mappings | 1 |
| identity_versions | 6（approved 6） |
| personality_versions | 6（approved 1 / candidate 5） |
| relationship_facts | 12（approved 12） |
| memory_items | 0 |
| memory_reviews | 0 |
| cognitive_events | 20（cognition 19 / continuity 1；当前均为 legacy.v1） |
| chat_sessions | 2 |
| chat_messages | 120 |
| mia-chat Edge Function | v9 ACTIVE |
| mia-chat-auth Edge Function | v1 ACTIVE |
| cognitive_state_versions / concept_nodes / concept_edges | 0 / 0 / 0（结构已部署） |
| goal_records / goal_events | 0 / 0（结构已部署） |
| world_entities / world_relation_edges | 0 / 0（结构已部署） |
| action_proposals / action_reviews / action_outcomes / governance_audit | 0 / 0 / 0 / 0（结构已部署） |
| learning_candidates / learning_reviews | 0 / 0（结构已部署） |
| migration history | 17 项 Brain V2 相关迁移记录 |
| 后台任务 | 本蓝图不创建、不授权创建 |

**Phase R 性能索引校准（2026-12-19）：** migration 20261219144847 为所有新增外键补齐覆盖索引；Supabase Performance Advisor 的 unindexed_foreign_keys 已清零。保留空表未来查询所需索引，当前 unused_index INFO 不代表故障，后续根据真实查询计划再做精简。\n\n**Phase 6 部署记录（2026-12-19）：** learning_candidates / learning_reviews 已部署，所有候选必须带证据，审核仅接受 owner 明确确认，已应用快照必须属于同一主体和脑区。合成事务验证候选审核、版本关联、跨主体拒绝和回滚；两张表保持空表，没有自动演化。\n\n**Phase 5 部署记录（2026-12-19）：** action_proposals、action_reviews、action_outcomes、governance_audit 已部署；行动结果写入前必须存在最新 owner approved 审批，cognitive_events.audit_id 已建立外键。合成事务验证审批门槛、审计引用和回滚；所有表为空，没有启用任何实际外部行动。\n\n**Phase 4 部署记录（2026-12-19）：** world_entities / world_relation_edges 已部署，采用 owner_resident_id 作用域和复合外键隔离不同主体的图谱；合成事务测试验证跨主体关系拒绝与不可变性，回滚后保持空表。没有迁移或复制现有关系事实。\n\n**Phase 3 部署记录（2026-12-19）：** 目标定义与生命周期账本 goal_records / goal_events 已部署，均为空；情绪/价值采用统一事件账本和版本化状态快照，不另建重复表。合成事务测试验证追加、证据门槛和回滚。没有自动生成目标或新增后台任务。\n\n**Phase 2 部署记录（2026-12-19）：** 三张认知状态/概念图谱表已在生产创建；没有插入任何真实或合成长期数据，没有新增 RPC、模型调用、聊天查询或后台任务。权限、append-only、复合外键及事务回滚测试通过。\n\n**最终验收定义：** 八个脑区都有明确数据契约、来源与权限边界；所有需要独立生命周期的对象都有版本/审核/审计关系；真实聊天闭环经过浏览器和数据库验证；资源预算满足聊天优先；没有后台常驻任务。仅仅创建表不算完成全脑建设。
