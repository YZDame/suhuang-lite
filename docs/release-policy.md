# Suhuang Lite 发布策略

Lite 是持续开发主线。当前 package.json 和 lockfile 的版本为 0.2.0。Chrome manifest 目前有独立版本；后续以一个发布组同步版本为目标，发布前检查实际历史版本，保持浏览器扩展版本单调递增。

采用 SemVer：
- PATCH（0.2.1、0.2.2）：兼容修复、稳定性与安全加固。
- MINOR（0.3.0）：新的可选评分协议或模型能力；仍处于 0.x 时也应明确迁移影响。
- MAJOR（1.0.0 以后）：不兼容公共契约。0.x 如有不兼容也必须公告、提高 minor 并提供迁移指南。

建议 0.2.1 汇集兼容性及输出可靠性修复；0.3.0 在可选二元判分、模型实验验收后发布，0.4.x 逐步引入跨宿主/适配器生态。不承诺固定交付日期。

## 发布检查

1. 每个功能/修复独立 PR，必要时使用 draft。合并前 npm ci、npm run check、npm test；涉及网页动作需合成 fixture 验证，不以真实分数提交做 CI。
2. 发布 PR 单独同步 package.json、package-lock.json（根包版本）、chrome/manifest.json（或明确记录其独立版本映射）、README/官网安装与兼容版本。npm pack --dry-run 检查 MIT LICENSE、Skills、示例、必要运行代码；Chrome ZIP 同样包含许可证且不带凭据或学生数据。
3. 主分支合并后创建 vX.Y.Z tag，Release notes 列明新增、修复、兼容性与迁移、已知限制。npm 与 Chrome 资产使用同一已验证提交，校验公开下载和安装路径。不从未通过 CI 的分支发布。
4. 先发布预览版本（如 0.3.0-beta.1）供合成/获准环境验证，稳定后发布正式版本。发布失败时停止推广，修复后新版本发布；不覆写已有 npm 版本或 tag。
5. 官网只维护当前 Lite 安装与购买入口；旧仓库按单独迁移 PR/归档计划处理，不在本次文档 PR 修改其可见性。

待后续根据实际 GitHub Actions 与 npm 发布配置补齐自动化；本 RFC 不声称已有发布流水线。
