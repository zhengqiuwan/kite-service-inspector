# Kite Service Inspector

面向 Kite x402 服务的准入预检查与巡检工具。提交方向：**x402-evaluation**。

输入服务 URL、预期收款地址、网络和价格，自动检查：

- 未付款是否返回 402，格式错误的付款凭据是否被拒绝。
- `PAYMENT-REQUIRED` 是否符合 x402 v2 格式。
- Kite 网络、代币地址、EIP-712 域、收款地址与价格是否正确。
- 多次请求的付款条件是否变化。
- 本轮观测的响应比例与耗时。

每次运行生成带时间戳的 JSON 和 Markdown 报告，包含逐项检查结果、响应摘要
哈希和观测时间，便于复现和对比。无需钱包和私钥，不构造有效付款、不调用结算。

## 运行

安装 Node.js 22 或更高版本，无第三方依赖：

```sh
npm run check
npm run demo
node src/cli.js --config targets.json --samples 3 --out reports
```

配置参考 `examples/targets.example.json`，其中域名和地址是占位值，使用前需替换。
演示会启动四个本地模拟服务：正常、错误价格、未设支付门槛、价格变化。

## 如何理解结果

- `fail`：存在明确不符合预期的检查结果。
- `partial`：本轮协议预检查通过，但不能据此认定服务已通过完整准入。
- `unverified`：真实付款履约、链上结算、上游失败不扣费、长期可用性等尚未验证。

不把 402 响应当作服务真实性或完整收费行为的证明。报告会明确列出这些边界。
巡检工作流模板在 `ci/inspection.yml.example`，默认没有启用定时扫描。

提交说明见 [SUBMISSION.md](SUBMISSION.md)，演示报告见 [DEMO_REPORT.md](DEMO_REPORT.md)。
