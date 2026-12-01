# 苏黄共阅

一个独立的 DeepSeek Harness 插件和一个小型 Chrome 扩展。使用 Markdown Spec 在智学网阅卷，填入 Suhuang Pro 激活码后，可使用 Harness 模型或自定义 API。官方模型 API 按量计费暂未开通。点击左侧边栏图标会在**右侧边栏**打开阅卷台（无活跃会话时回退到主面板），也可在 **设置 → 苏黄共阅** 管理阅卷参数与去重标记。

## 项目理念

苏黄共阅希望降低教师使用 AI 辅助阅卷的技术门槛和经济成本，同时保留教师对评分标准、模型选择和复核过程的自主权。

项目以 MIT 协议开放源代码，欢迎社区共建共享。官方版本采用一次性激活收费模式，以覆盖前期开发、持续维护和必要的运营成本为主要目标，在可持续维护的前提下尽可能降低教师的使用成本。第三方模型调用费用另计。

## 安装和使用

1. 在桌面 DeepSeek Harness 的「插件 → 添加插件」输入 [`dsh-suhuang-lite`](https://www.npmjs.com/package/dsh-suhuang-lite)。可使用 npm 官方源或中国大陆镜像。插件启用后，左侧栏会出现「苏黄共阅」。
2. 从 [GitHub Releases](https://github.com/YZDame/suhuang-lite/releases) 下载 Chrome 扩展 ZIP。解压后到 `chrome://extensions` 打开开发者模式，用「加载已解压的扩展程序」选择 `chrome/` 目录。
3. 在 [官网定价页](https://suhuangscroll.com/pricing) 一次性购买 Suhuang Pro。Dodo Payments 把激活码发到结账邮箱。打开「设置 → 苏黄共阅」，填入激活码，选择 DeepSeek Harness 模型或支持图像输入的自定义 API。
4. 在 Chrome 打开智学网的具体阅卷题目，点击扩展连接当前标签页。在 DSH 选择对应的 Markdown 评分细则，确认模型就绪后启动。按量计费暂未开通。

从源码安装时，先运行 `npm ci`，再到 Harness 选择仓库目录。Chrome 扩展可加载仓库的 `chrome/`。完整步骤见[官网使用说明](https://suhuangscroll.com/docs)。

插件的 Node Host 随 DSH 启停，Chrome 桥监听 `127.0.0.1:17647`。DSH 与 Chrome 需在同一台机器上。

## 随插件安装的 Skills

- [`suhuang-spec`](skills/suhuang-spec/SKILL.md) 将题目、参考答案和给分要求整理为可载入的 Markdown 细则。附带插件同款解析器的校验入口。
- [`suhuang-adapter`](skills/suhuang-adapter/SKILL.md) 在源码中评估和编写新站点的适配方案。当前扩展内置智学网。
- [`suhuang-stats`](skills/suhuang-stats/SKILL.md) 分析得分分布、阅卷耗时和复核情况。在插件设置点击「导出统计 JSON」，再把文件放入 DSH 会话。

启用插件后，在 DSH 会话里点名相应 Skill。Skill 可在激活前使用。

## Spec 规范与示例

仓库 [`examples/`](examples/) 提供三份可直接参考的合成题模板（兼容 Obsidian YAML frontmatter，亦支持旧式 `suhuang-spec` 元数据代码块）：

- [`examples/single-question.md`](examples/single-question.md)：`single` 单题总分模板，包含评分步骤 `criteria`、`ignore_rules` 与复核阈值配置。
- [`examples/fill-blank.md`](examples/fill-blank.md)：`fill_blank` 多空填空模板，展示 `blanks` 空位定义、`score_step: 0.5` 半分配置与 YAML 多行块答案。
- [`examples/fill-blank-binary.md`](examples/fill-blank-binary.md)：设置 `fill_blank_mode: binary` 后，每空按细则计满分或零分。任一空无法确定时停止并等待人工复核。填空题默认沿用按分值判分。

常用 Spec 选项说明：

- **半分评分（`score_step`）**：默认 `1`（仅整数分）；设为 `0.5` 后，允许在 `maxScore`、`blanks[].maxScore`、`criteria[].score` 及模型给分中使用 `0.5` 步长（如 `1.5`、`2.5`）。
- **含逗号填空答案（`answer: |`）**：多空 `fill_blank` 推荐使用 YAML 多行块 `answer: |` 按每行一空书写，避免坐标 `(2, -1)` 或区间 `[-1, 3)` 中的逗号被误拆分（单空 `fill_blank` 亦不会按逗号拆分）。填空分按 `blanks` 顺序写入，逐空校验 ID、满分与总分之和。
- **复核阈值与关键词**：`review_confidence_threshold`（默认 `0.9`）低于阈值时停止阅卷；`review_reason_markers` 命中模型理由关键词时停止；`flagged_image_confidence_threshold`（默认 `0.9`）控制复核停止时是否在内存中保留答题卡预览。
- 当前上限为 48 KiB 的 UTF-8 Spec 和 6 MiB 的单张 PNG、JPEG 或 WebP 答题图。

## 模型连接方式

| 方式 | 行为 |
|---|---|
| 官方模型 API 按量计费 | 暂未开通。 |
| 使用 DeepSeek Harness 模型 | 需要激活 Suhuang Pro。优先跟随当前会话模型，其次使用 Harness 默认模型或内置账户通道。所选模型须支持图片输入。 |
| 自定义 API | 激活 Suhuang Pro 后，在「设置 → 苏黄共阅 → 自定义 API」填写 Base URL、完整 Model ID 和 API Key。使用支持图片输入的 OpenAI 兼容 Chat Completions 接口。可以填写供应商提供的 Base URL（如 `https://example.com/v1`）或完整的 `/chat/completions` 地址。密钥由 DSH 凭据服务保存，更换服务地址时请填写对应的密钥。 |

面板实时显示当前使用的模型通道与来源。失败时不会在模式之间自动切换。遇到临时网络故障、5xx 或 429 限流时会在 75 秒总时限内短暂退避重试最多 1 次（401/402/403 鉴权或额度错误及用户中止不重试）；若模型输出因长度被截断，会扩充输出上限重试 1 次。

### 激活码

激活码由 Dodo Payments 发放并验证，保存在 DSH 凭据服务中。换机时可在旧客户端解除本机激活。

## 阅卷行为

- **评分展示与复核停止**：DSH 面板展示已完成份数、最近得分、置信度、分空得分与模型评分理由。评分结构或分值校验失败时，在同一 75 秒时限内重新判读一次。连续两次校验失败则停止，交由人工复核当前答卷。低置信度、命中复核关键词、题目变化或网页无法确认提交时，运行立即停止并显示具体原因。启用复核预览时，连续两次校验失败、置信度低于 `flagged_image_confidence_threshold` 或命中 `review_reason_markers` 均会保留内存中的答题图，可点击 **查看当前答题卡** 核查（下次启动、完成、停止或退出时清理，自定义 API 模式下不写入磁盘）。
- **智学网页面适配与后台保活**：每轮只在已连接的一个智学网标签页、当前题目上执行。扩展按优先级识别答题图（含 `<canvas>`），适配智学网传统得分框与 Element UI 输入框并派发完整键盘与输入事件，支持识别多种原生提交按钮形态，以及 hash 路由、长/字母数字题号与卷号、非单调卷号和画布/同 URL 答卷（在分值框清空后）的翻页确认。活跃阶段由 Service Worker 主动定时驱动轮询并辅以 `chrome.alarms` 兜底，切回 DSH 窗口时也能保持后台标签页响应。
- **去重标记与单卷手动解锁**：本插件在 `~/.suhuang-lite/` 目录保存本地设置以及去重所需的答卷哈希、提交状态与时间。提交情况不明或命中已有提交标记时保留该卷标记并停止。未在运行中时，可在 DSH 面板展开 **最近提交标记** 查看记录（标注已确认或未确认），**请先在智学网确认该卷未提交后再解除**，点击 **解除标记**（或被阻止提示区的 **解除此卷标记**）仅清除该条 64 位哈希标记；运行期间禁止解锁。
- **扩展取图与隐私边界**：Chrome 扩展仅从已绑定的智学网标签页读取答题图、答卷标识和评分控件，只点击已识别的智学网原生提交按钮。取图优先保留原始图片字节并以画布兜底：同源图片（含同源 `blob:`）直接拉取（仅同源凭据），外部 `https://` 图床通过无凭据 CORS 获取，跨子域 `https://*.zhixue.com` 图片由后台 Service Worker 代拉并校验 6 MiB 上限与图片头；不会将登录凭据或 Cookie 发送给 Host、模型或非智学网图床。真实阅卷请从面板主动启动，并确保已获准使用对应数据和模型连接方式。

## 本地检查

```sh
npm ci
npm run check
npm test
```

`npm run check` 检查 `index.js`、`client.js`、`src/*.js` 与 `chrome/*.js` 的语法；`npm test` 运行全部 Node Host、Spec、DOM 适配与扩展执行器测试。测试使用合成答卷、模拟模型和本地 HTTP。真实智学网的页面版本、账户权限和联网模型调用需要在获准的测试环境中单独核验。

## 开源与社区共建

欢迎教师分享使用经验、反馈问题和提出需求，也欢迎开发者通过 Issue 或 Pull Request 参与功能改进、评分规范完善、测试和阅卷平台适配。

目前内置智学网适配，开发者可参考 [suhuang-adapter](skills/suhuang-adapter/SKILL.md) 探索其他平台的适配方案。请使用合成或经授权且适当脱敏的数据进行开发与测试，不要在公开仓库提交真实学生答卷、账号凭据或 API Key。

## Roadmap

以下为后续规划，尚不代表已实现的功能：

- 将评分引擎与平台适配逻辑进一步解耦，建立统一的 Adapter API、开发文档及测试规范。
- 支持独立安装和维护的阅卷平台适配器，以智学网适配器作为参考实现。
- 探索通过 DeepSeek Harness 现有插件分发机制或其他合适的插件市场发布社区适配器，逐步形成开放的适配器生态。

## 商业授权与开源许可

Suhuang Pro 激活码用于官方发行版本的授权验证。MIT 许可覆盖本仓库以该协议发布的源代码，用户可以依照许可条款自行修改、构建、使用和分发，包括修改本地授权逻辑；分发时须保留版权声明及许可文本。购买激活码并非取得 MIT 源码使用权的前提，也不包含第三方模型服务的使用额度。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
