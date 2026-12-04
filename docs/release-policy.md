# Suhuang Lite 发布策略

Lite 是持续开发主线。npm 版本以 `package.json` 和 `package-lock.json` 的根包版本为准。Chrome 扩展版本以 `chrome/manifest.json` 为准。同步发布前先核对两端历史版本，确保各自的版本号递增。

## 版本号策略：小步发布、延迟阶段升级

采用 SemVer 格式 `MAJOR.MINOR.PATCH`。三个字段均为独立的非负整数，不是十进制小数；PATCH 不设 9、99 或其他人为上限。例如 `0.2.8 → 0.2.9 → 0.2.10 → 0.2.11`，持续迭代至 `0.2.123` 也完全有效。禁止前导零；不得为了数字整齐或 PR 数量而提前提升 MINOR。

在 0.x 早期开发阶段，采用明确的项目级发布约定（版本格式兼容 SemVer，但 PATCH 的含义比稳定期 SemVer 更宽）：

- PATCH（0.2.1、0.2.2、……）：每个通过验证、具备独立交付价值的小更新递增一次。允许兼容修复、稳定性、安全加固、提示词/UI 优化及不破坏现有使用方式的小型可选功能；可合并多个相关 PR 后一起发布，不要求每个 PR 都发版。纯内部文档或未对外发布的实验不必占用版本号。
- MINOR（0.3.0 等）：仅在产品能力、公共契约或整体架构出现明确的阶段性变化时提升。0.x 若有不兼容的 Spec、适配器、安装或配置迁移，必须至少提升 MINOR，提供迁移说明，不得以 PATCH 隐藏破坏性变化。
- MAJOR：核心公共契约稳定、经过充分验证后再考虑 1.0.0；进入稳定期后遵循标准 SemVer 的 PATCH 修复、MINOR 兼容功能、MAJOR 不兼容变更规则。

当前优先长期维护 0.2.x。评分可靠性、可选二元判分、模型实验与小型功能在兼容且通过验收时均可逐步纳入 0.2.x；跨宿主支持或社区适配器生态等重大里程碑是否需要 0.3.0，由届时的实际架构变化决定，不提前绑定版本号或发布日期。每次发布前核对 npm、GitHub Release 和 Chrome 扩展已发布的版本，再确定下一版。

## 发布检查

1. 每个功能/修复独立 PR，必要时使用 draft。合并前 npm ci、npm run check、npm test；涉及网页动作需合成 fixture 验证，不以真实分数提交做 CI。
2. 发布 PR 单独同步 package.json、package-lock.json（根包版本）、chrome/manifest.json（或明确记录其独立版本映射）、README/官网安装与兼容版本。npm pack --dry-run 检查 MIT LICENSE、Skills、示例、必要运行代码；Chrome ZIP 同样包含许可证且不带凭据或学生数据。
3. 主分支合并后创建 vX.Y.Z tag，Release notes 列明新增、修复、兼容性与迁移、已知限制。npm 与 Chrome 资产使用同一已验证提交，校验公开下载和安装路径。不从未通过 CI 的分支发布。
4. 先发布预览版本（如 0.2.3-beta.1；发布 npm 预览版须使用 `npm publish --tag beta` 等 dist-tag，避免覆盖 `latest`）供合成/获准环境验证，稳定后发布正式版本。发布失败时停止推广，修复后新版本发布；不覆写已有 npm 版本或 tag。
5. 官网只维护当前 Lite 安装与购买入口；旧仓库按单独迁移 PR/归档计划处理，不在本次文档 PR 修改其可见性。

推送版本标签后，`publish-npm.yml` 会校验标签与根包版本、运行检查和测试，然后通过 npm Trusted Publishing 发布通过验证的 tarball。`dsh-suhuang-lite` 的 Trusted Publisher 应绑定 `YZDame/suhuang-lite` 的 `publish-npm.yml` 和 `npm` 环境，并允许直接发布。稳定版使用 `latest`，beta 版使用 `beta`，其他预览版使用 `next`。GitHub Release 和 Chrome 扩展资产仍走各自的发布流程。
