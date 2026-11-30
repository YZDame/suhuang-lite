# RFC：跨宿主与 Skills

状态：提案；Lite 为唯一持续开发主线。保留原 DSH 插件用户路径。

## 宿主分层

- 核心：Spec 解析、评分协议、确定性计分、RunController、提交许可、统计。不得依赖 DSH 或 WorkBuddy。
- Host adapter：凭据读写、模型能力发现/调用、附件生命周期、宿主 UI/Skills 注册。宿主不实现评分业务。
- DSH：现有 account.llm、credentials、attachments、ctx.skills 均封装为宿主能力；逐步移除核心对具体宿主的依赖。
- WorkBuddy：先验证其官方扩展、工具调用、本地服务和凭据接口；不假设它支持 DSH 相同的 UI 或长驻进程。若仅提供 Skills，则通过显式用户启动的本地桥接 API 使用核心，不让 Agent 直接写分或提交。

## Skills 维护与分发

当前 suhuang-spec 的 validate.mjs 直接引用 src/spec.js，examples 也在仓库根目录；suhuang-adapter 和 suhuang-stats 文档引用 DSH。先提取版本化 Spec/统计格式契约、校验器和可独立安装的示例。每个 Skill 的宿主无关正文与宿主专属指引分离。

先在 Lite 统一维护，CI 从同一源打包 DSH、WorkBuddy（验证实际格式后）及其他 Agent Skills。若需要独立社区发布节奏，创建 suhuang-skills 作为公开源码/分发仓库，通过固定核心版本或生成产物同步；不得手工双写解析器或评分规则。分发包附 MIT LICENSE 和兼容版本。

## 验收

- 同一 Spec 和模型决策在不同宿主下得到相同规范化结果。
- 单元测试以 fake host 验证凭据缺失、无视觉能力、取消、附件清理；不使用真实学生数据。
- 宿主不得越过 RunController 的提交许可、重复提交保护与人工复核。
- WorkBuddy API 能力、上架条款、凭据和图像存储行为验证后，才实现或对外承诺支持。
