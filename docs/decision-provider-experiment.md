# 决策模型实验（不进入正式阅卷）

候选：
- [阿里云百炼决策模型 API](https://help.aliyun.com/zh/model-studio/decision-model-api)：正式 decision-model 支持图像，最多 16 个问题；使用 choice（三分类），而非强迫是非判断。
- [火山方舟 System One API](https://docs.volcengine.com/docs/ark/system-one-api?lang=zh)：独立的 beta 接口，使用自己的鉴权和请求头；可用账号与模型待验证。
- [DeepSeek JSON Output](https://api-docs.deepseek.com/zh-cn/guides/json_mode/)：生成式对照组；DSH 内部能力不能从公开 API 文档推断。

阿里云实验模块位于 `experiments/decision-provider/aliyun-system-one.js`，提供请求构造、响应校验和独立 HTTP 调用。可在源码仓库运行 `node --test test/system-one-provider.test.js` 验证模拟请求。实验模块随源码提供，与正式阅卷入口及 npm 发布包隔离。用户需显式选择供应商并授权图像传输，不能自动把真实答卷发送到新供应商。禁止在日志记录答卷、凭据和学生信息。

后续评测：用固定合成答卷、等价表达、错空、字迹不清、易混符号等样本，人工双标注并解决分歧。对同一图像和 Spec 比较 DSH、兼容视觉 API、决策模型；分开记录输出格式错误、评分错误、复核、延迟 P50/P95、单卷成本。概率/置信度仅作原始分值；按题型、模型版本和阈值做独立校准。上线前必须验证误自动提交率与覆盖率，默认不启用自动提交。真实接口和真实阅卷均未测试。
