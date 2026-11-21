# 苏黄共阅

一个独立的 DeepSeek Harness 插件和一个小型 Chrome 扩展。使用 Markdown Spec 在智学网阅卷，默认走苏黄账户的官方模型通道。开通并启用 Suhuang Pro 后，也可使用 Harness 模型或自定义 API。点击左侧边栏图标会在**右侧边栏**打开阅卷台（无活跃会话时回退到主面板），也可在 **设置 → 苏黄共阅** 管理阅卷参数与去重标记。

## 安装

需要 DeepSeek Harness `0.2.2-rc.5` 或更新的兼容版本、Node.js `22.13+` 和桌面 Chrome 120+。

1. 在桌面版 Harness 打开 **插件 → 添加插件**，输入 npm 包名 [`dsh-suhuang-lite`](https://www.npmjs.com/package/dsh-suhuang-lite)。启用后点击左侧栏的 **苏黄共阅** 打开阅卷面板，或在 **设置 → 苏黄共阅** 配置参数。从源码安装时，先运行 `npm ci`，再在 Harness 里选择本目录。
2. 从 [GitHub Releases](https://github.com/YZDame/suhuang-lite/releases) 下载并解压 `suhuang-zhixue-extension.zip`。在 Chrome 打开 `chrome://extensions`，启用开发者模式，选择 **加载已解压的扩展程序**，指向解压出来的 `chrome/`。从源码安装时，选择源码目录里的 `chrome/`。
3. 登录智学网并打开要处理的阅卷页，在该 Chrome 标签页点扩展图标一键连接当前页（无需配对码）。空闲时可在扩展弹窗点击 **断开连接** 解绑当前页；换标签页或重启 Chrome 后，在目标页重新连接。
4. 在 **设置 → 苏黄共阅** 登录官网账号，在 DSH 面板选择 `.md` Spec（可参考 [`examples/single-question.md`](examples/single-question.md) 与 [`examples/fill-blank.md`](examples/fill-blank.md)）和模型连接方式。确认 Spec 对应智学网当前题目，点击 **启动阅卷**。点击 **停止阅卷** 会取消待处理评分和未领取的提交许可，已经进入提交阶段的一份可能先收尾。

本项目自带 Node Host，随 DSH 启停。它不需要安装苏黄共阅 Runtime。Chrome 桥监听 `127.0.0.1:17647`，同一台机器只启用一个本项目的 Host 实例。Chrome 和 Harness 应运行在同一台机器上。

## Spec 规范与示例

仓库 [`examples/`](examples/) 提供两份可直接参考的合成题模板（兼容 Obsidian YAML frontmatter，亦支持旧式 `suhuang-spec` 元数据代码块）：

- [`examples/single-question.md`](examples/single-question.md)：`single` 单题总分模板，包含评分步骤 `criteria`、`ignore_rules` 与复核阈值配置。
- [`examples/fill-blank.md`](examples/fill-blank.md)：`fill_blank` 多空填空模板，展示 `blanks` 空位定义、`score_step: 0.5` 半分配置与 YAML 多行块答案。

常用 Spec 选项说明：

- **半分评分（`score_step`）**：默认 `1`（仅整数分）；设为 `0.5` 后，允许在 `maxScore`、`blanks[].maxScore`、`criteria[].score` 及模型给分中使用 `0.5` 步长（如 `1.5`、`2.5`）。
- **含逗号填空答案（`answer: |`）**：多空 `fill_blank` 推荐使用 YAML 多行块 `answer: |` 按每行一空书写，避免坐标 `(2, -1)` 或区间 `[-1, 3)` 中的逗号被误拆分（单空 `fill_blank` 亦不会按逗号拆分）。填空分按 `blanks` 顺序写入，逐空校验 ID、满分与总分之和。
- **复核阈值与关键词**：`review_confidence_threshold`（默认 `0.9`）低于阈值时停止阅卷；`review_reason_markers` 命中模型理由关键词时停止；`flagged_image_confidence_threshold`（默认 `0.9`）控制复核停止时是否在内存中保留答题卡预览。
- 当前上限为 48 KiB 的 UTF-8 Spec 和 6 MiB 的单张 PNG、JPEG 或 WebP 答题图。

## 模型连接方式

| 方式 | 行为 |
|---|---|
| 官方通道 | 默认选项。插件自动准备只用于官方阅卷的调用凭据，经苏黄账户服务调用模型，并按用量扣减账户余额。 |
| 使用 DeepSeek Harness 模型 | 需要启用 Suhuang Pro。优先跟随当前会话模型，其次使用 Harness 默认模型或内置账户通道。所选模型须支持图片输入。 |
| 自定义 API | 需要启用 Suhuang Pro。设置页可配置 Base URL、模型和 API Key，密钥由 DSH 凭据服务保存。所选 Chat Completions 接口须支持图片输入。 |

面板实时显示当前使用的模型通道与来源。失败时不会在模式之间自动切换。遇到临时网络故障、5xx 或 429 限流时会在 75 秒总时限内短暂退避重试最多 1 次（401/402/403 鉴权或额度错误及用户中止不重试）；若模型输出因长度被截断，会扩充输出上限重试 1 次。

### 苏黄账户通道

在「设置 → 苏黄共阅」使用官网账号登录，插件会查询余额和 Pro 资格。官方 DeepSeek Flash 通道的阅卷凭据由插件自动准备，模型请求由 New API 按量计费。购买 Pro 的账号可在设置里启用 Harness 模型或自定义 API 配置。付款后点击「刷新余额与 Pro」即可同步资格。部署与易支付模拟充值见 [账户服务配置](deploy/account/README.md)。

## 阅卷行为

- **评分展示与复核停止**：DSH 面板展示已完成份数、最近得分、置信度、分空得分与模型评分理由。分数结构不合法、超出分值、低置信度、命中复核关键词、题目变化或网页无法确认提交时，运行立即停止并显示具体原因（含建议得分、置信度、触发词与模型理由）。因复核停止且置信度低于 `flagged_image_confidence_threshold` 或命中 `review_reason_markers` 时，答题图会留在内存中供面板点击 **查看当前答题卡** 核查（下次启动、完成、停止或退出时清理；自填 API Key 模式下不写入磁盘）。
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

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
