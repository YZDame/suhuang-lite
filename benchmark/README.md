# 离线阅卷评测

运行：`node benchmark/metrics.mjs benchmark/synthetic-results.json`（单文件汇总）或 `node benchmark/metrics.mjs <baseline.json> <candidate.json>`（按同一 case ID 配对对比）。示例是假数据，只验证指标计算，不代表真实模型成绩。

每种模型/版本/宿主/提示词/阈值单独生成结果文件，同一评测集使用相同唯一 case ID、人工核对的 expected 分数和 maxScore；保留错题、等价数学表达、字迹模糊、多空和部分分案例。测试集与阈值校准集分离，按题型和图像质量分层报告时请先按切片过滤结果再运行汇总。不得把合成样本性能直接推广到真实答卷。

状态：accepted 表示在离线模拟中允许自动评分（并非已向网站提交），review 人工复核，invalid 格式或业务校验失败，transport_error 请求失败。只有 accepted 可含 predicted，任何不确定输出不得被当作 0 分。

指标：覆盖率=accepted/N；误自动评分率=wrong/N；接受样本准确率=(accepted-wrong)/accepted；同时报告复核率（reviewRate）、格式失败率（formatFailureRate）、传输错误率（transportErrorRate）、接受样本平均绝对误差以及全体样本端到端 P50/P95（p50Ms/p95Ms，含失败/复核样本）与接受样本 P50/P95（acceptedP50Ms/acceptedP95Ms）。没有接受样本时准确率、MAE 与接受样本延迟为 null，不能宣称 100% 正确。另行记录真实用量/费用与模型版本；当前脚本不估算未经验证的费用。

在独立合成环境验证后，再使用有权限且适当脱敏的真实样本进行受控实验；不公开答卷、身份、凭据，不在评测中提交真实成绩。上线阈值由教师确认，以误自动评分风险而非速度单独决定。
