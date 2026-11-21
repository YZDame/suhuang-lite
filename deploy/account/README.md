# 苏黄共阅 Lite 账户服务

New API 提供用户注册、登录、钱包、充值订单和模型分流。PostgreSQL 保存账户与账务数据。Lite 使用同一个账户站点的 `/sign-in`、`/keys`、`/wallet` 和 `/v1/chat/completions`。正式域名为 `https://account.suhuangscroll.com`。本地调试可在启动 DSH Host 前设置 `SUHUANG_API_BASE=http://127.0.0.1:3301`。

## 首次配置

1. 将本目录放到主机部署目录。复制 `.env.example` 为权限为 `0600` 的 `.env`，分别生成数据库密码、会话密钥和加密密钥。
2. 运行 `docker compose -p suhuang-lite-account up -d`。账户服务默认绑定主机的 `127.0.0.1:3301`。用 `ssh -N -L 3301:127.0.0.1:3301 aliyun-us` 从本机进入。
3. 由所有者通过初始设置页填写自己的 Root 管理员账号。普通用户走注册页，保持普通用户角色。开启公开访问前，确认只有所有者账号具备管理权限，用普通账号验证管理页面和 API 均被拒绝。测试库和生产库使用独立 Compose 项目及卷。
4. 在 New API 的「计费与支付」选择人民币余额显示。核对网关收款价、钱包余额增加额及汇率，确保充值的人民币金额与产品约定一致。只配置一个 `deepseek-flash` 官方上游渠道，由 New API 保管 DeepSeek Key。
5. 将阿里云 DNS 的账户子域名指向服务器，在反向代理为该域名启用 HTTPS 并转发给 3301。设置 `ACCOUNT_COOKIE_SECURE=true`、`ACCOUNT_PUBLIC_ORIGIN=https://account.suhuangscroll.com`，并按反代地址配置 New API 的 `TRUSTED_PROXIES`。

## 本地模拟充值

在隔离测试数据库启用 `compose.sandbox.yaml`，配置独立生成的 `EPAY_SANDBOX_KEY` 并执行：

```bash
docker compose -p suhuang-lite-sandbox -f compose.yaml -f compose.sandbox.yaml up -d
```

通过 SSH 隧道同时转发 3301 和 3302（本机 Docker 则直接访问）。New API 易支付地址设为 `http://127.0.0.1:3302`，商户 ID 使用 `suhuang-lite-test`，商户密钥使用 `EPAY_SANDBOX_KEY`，签名模式选 MD5，支付方式选 `wxpay`。从普通用户钱包创建订单，在模拟收银台点击「模拟付款成功」，再核对订单与余额。重复确认同一订单应保持到账金额不变。

## 商户收款

在正式账户实例中使用所选易支付服务商签发的网关、商户 ID 和商户密钥。将外部回调基础地址设为账户 HTTPS origin，易支付异步回调由 New API 在 `/api/user/epay/notify` 验签入账。正式收款前用服务商的测试商户重复检查创建订单、到账、重复通知和对账。

## Lite 账号绑定

用户在 Lite 的设置页直接登录苏黄账号。插件在使用官方通道前自动准备一个仅允许调用 `deepseek-flash` 的凭据，由 DSH 凭据服务保存。设置页可刷新余额和 Pro 权益，并打开官网账户页充值。
