# Kite Service Inspector

**Inspect x402 payment gates, detect billing drift, and export reviewable evidence.**

A standalone `x402-evaluation` project for Kite service reviewers and operators.
Give it an endpoint and the expected network, recipient and price. It repeats
unsigned GET requests, probes malformed-payment rejection, validates x402 v2
challenges, and writes timestamped JSON and Markdown reports.

**No wallet, private key, paid request, or npm dependency required.**

[中文说明](docs/README.zh-CN.md) · [Submission](docs/SUBMISSION.md) · [Sample report](docs/DEMO_REPORT.md)

## Quick start

Requires Node.js 22+.

```sh
npm run check
npm run demo
```

The demo starts four local fixture endpoints and writes `reports/demo.json`
and `reports/demo.md`. It detects the overpriced, unguarded and drifting
services. A well-formed service receives **partial**, never "approved": real
paid fulfillment, on-chain settlement and failure billing remain unverified.

## Inspect your service

Copy `examples/targets.example.json` and replace its placeholder URL and wallet
with an endpoint you are authorized to inspect. Prices are decimal strings.

```sh
node src/cli.js --config targets.json --out reports --samples 3 --timeout-ms 5000
```

Each target receives `samples` unsigned GETs plus **one malformed-payment GET**.
No valid payment is constructed. Redirects are not followed. HTTPS is required;
`--allow-local` permits HTTP only for explicit loopback fixture URLs.

| Exit code | Meaning |
| --- | --- |
| 0 | Protocol checks passed; paid behavior remains unverified |
| 1 | One or more service checks failed |
| 2 | Configuration or execution error |

## What is checked

| Check | Evidence |
| --- | --- |
| Unsigned access and malformed signature rejection | HTTP 402 for every probe |
| Challenge format | Bounded canonical base64 JSON with x402Version 2 |
| Resource binding | Exact advertised resource URL matches request |
| Network and scheme | Expected Kite network and `exact` scheme |
| Token and signer domain | Official Kite token address and EIP-712 metadata |
| Recipient and price | Expected payTo and exact integer token amount |
| Authorization duration | 1–3600 seconds; an inspector policy, not a protocol-wide limit |
| Billing stability | Canonical billing terms remain identical across unsigned samples |
| Observed availability and latency | Unsigned 402 ratio and sample p95 latency |

Each observation records UTC timestamp, status, latency, response size, SHA-256
body/challenge hashes and individual check outcomes. Raw bodies, raw headers
and query values are omitted from reports. Endpoint query strings are redacted;
a full-URL hash distinguishes different targets. Hashes identify observed bytes,
but do not prove those bytes came from a trusted service.

## Repeatable inspection / CI

Every CLI run creates a new timestamped pair of reports. Keep previous reports
for review instead of overwriting them. `ci/inspection.yml.example` contains an
opt-in GitHub Actions workflow for tests, manual inspection and report artifacts.
Copy it to `.github/workflows/inspection.yml` when enabling Actions; set the
repository variable `INSPECTOR_TARGETS_JSON` to your target configuration.
An example schedule is included but disabled until an operator chooses it.
No recurring job or external service scan is enabled by this repository.

## Scope and limits

- This is the unpaid preflight stage of service admission, not a full admission
  authority. No claim is made about real fulfillment, transaction settlement,
  charging on upstream failure, or long-term uptime. Those require paid probes
  and independent chain evidence; they are explicitly listed as unverified.
- Multiple payment options are allowed, but every `exact` option on the expected
  Kite network must match the configured terms. Other networks are outside scope.
- The CLI executes trusted local configuration. Do not expose it as an API for
  arbitrary user-supplied URLs: HTTPS targets may resolve to private networks.
  No DNS-based SSRF boundary is claimed. Do not put credentials in URL paths or
  query strings, even though query values are redacted from reports.
- Probes are sequential: 1–20 targets, 1–10 unsigned samples per target,
  100–30000 ms timeout, 64 KiB body limit, 24 KiB challenge limit, no redirects.
  Native Fetch applies the deadline to the full response, including body reads.
- Endpoint behavior can change between observations. A few samples are not an
  SLA, and malformed probes may affect server logs or rate limits.
- Evidence files are local, not signed or independently archived. Keep target
  configurations private if they include sensitive operational details.

## Roadmap

1. Current MVP: deterministic payment-gate checks, billing drift detection,
   bounded transport, evidence reports, local fixture demo and CI template.
2. Historical report comparison and outage trend summaries.
3. Opt-in budgeted testnet paid probes with transaction receipt verification.
4. Upstream failure billing tests against controlled services.

## References

Kite network/token metadata and integration requirements follow the
[official Kite x402 services repository](https://github.com/gokite-ai/kite-x402-services),
revision `893a27509648b660bbba626b0da59619a94f04ab` inspected during development.
This tool is independently implemented and is not an official Kite endorsement.

MIT license. Repository: https://github.com/zhengqiuwan/kite-service-inspector
