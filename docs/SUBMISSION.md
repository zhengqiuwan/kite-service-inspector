# KiteAI Bounty submission

**方向：** `x402-evaluation`

**项目：** Kite Service Inspector

**公开仓库：** https://github.com/zhengqiuwan/kite-service-inspector

**Commit SHA：** 使用仓库默认分支的最新提交（`git rev-parse HEAD`）。

## 本次交付说明

实现面向 Kite x402 服务的未付款准入预检查工具：重复请求候选端点，
检测 402 支付门槛、无效支付凭据拒绝、付款要求格式、网络与代币、收款地址、
价格精度、授权时限及计费条件变化。生成包含逐项结论、响应哈希、观测时间、
响应状态和延迟的 JSON/Markdown 报告，提供可重复运行的 CLI、四类故障演示、
自动化测试和可选 GitHub Actions 巡检模板。

## 验收

```sh
npm run check
npm run demo
```

- 测试验证正常与异常付款要求、浮点误差规避、响应大小限制、超时、重定向拒绝、
  价格变化、报告隐私和 CLI 退出码。
- `docs/DEMO_REPORT.md` 是本地模拟端点的实际演示输出。
- `ci/inspection.yml.example` 是供用户启用的巡检模板，不代表已开启云端定时任务。

## 交付边界

这是完整准入流程中的未付款预检查阶段。真实付费履约、链上交易和上游失败
不扣费尚未验证；报告统一标记为 `unverified`。模拟端点不是线上服务验收证据。
当前没有替用户提交活动看板，也没有为该项目执行真实支付。

后续在同一仓库实现历史报告比对、预算受限的测试网付费探测及交易凭证核验。
活动看板应绑定仓库所有者 `zhengqiuwan`；如果活动已登记其他仓库，先核实是否允许变更。
