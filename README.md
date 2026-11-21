# 苏黄共阅轻量版

一个独立的 DeepSeek Harness 插件和一个小型 Chrome 扩展。支持智学网和 DeepSeek Flash，工作流使用现有 Markdown Spec。在 DSH 点击启动后，扩展读取当前答题卡，插件评分，扩展填分并点击一次智学网原生提交。智学网自行翻页后继续。DSH 面板提供启动、停止、实时状态、最近评分详情（得分、置信度、分空得分与模型理由）、答题卡预览及提交标记管理。

## 安装

需要 DeepSeek Harness `0.2.2-rc.5` 或更新的兼容版本、Node.js `22.13+` 和桌面 Chrome 120+。

1. 在本目录运行 `npm ci`。在本机 Harness 的 **插件 → 添加插件** 里选择本目录。安装后从 Harness 左侧进入 **苏黄共阅轻量版**。
2. 在 Chrome 打开 `chrome://extensions`，启用开发者模式，选择 **加载已解压的扩展程序**，指向本目录下的 `chrome/`（已包含扩展图标）。
3. 登录智学网并打开要处理的阅卷页。在 DSH 面板复制 Chrome 配对码，然后在该 Chrome 标签页点扩展图标，粘贴配对码并连接当前页。空闲时可在扩展弹窗点击 **断开连接** 解绑当前页；换标签页或重启 Chrome 后，在目标页重新连接。
4. 在 DSH 面板选择 `.md` Spec（可参考 [`examples/single-question.md`](examples/single-question.md) 与 [`examples/fill-blank.md`](examples/fill-blank.md)）和模型连接方式。确认 Spec 对应智学网当前题目，点击 **启动阅卷**。点击 **停止** 会取消待处理评分和未领取的提交许可，已经进入提交阶段的一份可能先收尾。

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

## DeepSeek Flash 连接方式

| 方式 | 行为 |
|---|---|
| 自填 DeepSeek API Key | 默认选项。面板保存的密钥交给 DSH 凭据服务，仅供本插件使用。答题图经官方 Chat Completions API 内联发送给 `deepseek-flash`。 |
| 使用 Harness 的 DeepSeek 账户 | 复用 Harness 已登录账户的 `deepseek-account` 路由，同样指定 `deepseek-flash`。账户必须拥有该模型的图片调用能力。答题图通过 Harness 附件服务保存，DSH 的模型适配器还可能通过 DeepSeek Files 上传。选择这个模式前请确认允许相应保留。 |

面板的账户状态显示本机是否已存有登录凭据。实际模型权限、额度和图片能力以调用结果为准。DSH 会话当前选中的模型不影响阅卷，两种方式都固定使用 `deepseek-flash`，失败时不会自动切换模式。遇到临时网络故障、5xx 或 429 限流时会在 75 秒总时限内短暂退避重试最多 1 次（401/402/403 鉴权或额度错误及用户中止不重试）；若模型输出因长度被截断，会扩充输出上限重试 1 次。自填 API 的请求格式可见 [DeepSeek 图像理解文档](https://api-docs.deepseek.com/zh-cn/guides/vision/)。

## 阅卷行为

- **评分展示与复核停止**：DSH 面板展示已完成份数、最近得分、置信度、分空得分与模型评分理由。分数结构不合法、超出分值、低置信度、命中复核关键词、题目变化或网页无法确认提交时，运行立即停止并显示具体原因（含建议得分、置信度、触发词与模型理由）。因复核停止且置信度低于 `flagged_image_confidence_threshold` 或命中 `review_reason_markers` 时，答题图会留在内存中供面板点击 **查看当前答题卡** 核查（下次启动、完成、停止或退出时清理；自填 API Key 模式下不写入磁盘）。
- **智学网页面适配与后台保活**：每轮只在已连接的一个智学网标签页、当前题目上执行。扩展按优先级识别答题图（含 `<canvas>`），适配智学网传统得分框与 Element UI 输入框并派发完整键盘与输入事件，支持识别多种原生提交按钮形态，以及 hash 路由、长/字母数字题号与卷号、非单调卷号和画布/同 URL 答卷（在分值框清空后）的翻页确认。活跃阶段由 Service Worker 主动定时驱动轮询并辅以 `chrome.alarms` 兜底，切回 DSH 窗口时也能保持后台标签页响应。
- **去重标记与单卷手动解锁**：本插件在 `~/.suhuang-lite/` 目录保存随机配对码以及去重所需的答卷哈希、提交状态与时间。提交情况不明或命中已有提交标记时保留该卷标记并停止。未在运行中时，可在 DSH 面板展开 **最近提交标记** 查看记录（标注已确认或未确认），**请先在智学网确认该卷未提交后再解除**，点击 **解除标记**（或被阻止提示区的 **解除此卷标记**）仅清除该条 64 位哈希标记；运行期间禁止解锁。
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
