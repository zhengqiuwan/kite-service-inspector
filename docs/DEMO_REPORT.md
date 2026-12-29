# LOCAL FIXTURE DEMONSTRATION

> This report is generated from local inspection fixtures. It is not a production assessment and must not be used as admission approval.

# Kite Service Inspector report

Generated: 2026-09-23T16:34:04.550Z

**Scope:** unsigned requests and malformed-payment rejection only. A partial verdict is not admission approval.

**Verdicts:** `partial` means the unsigned/malformed-payment checks passed but paid fulfillment and settlement remain unverified. `fail` means at least one payment-gate, challenge-decode, amount, or billing-stability check failed.

| Service | Verdict | Unsigned 402 rate | p95 ms |
| --- | --- | --- | --- |
| healthy | partial | 100% | 9 |
| overpriced | fail | 100% | 1 |
| open | fail | 0% | 1 |
| drifting | fail | 100% | 0 |

### healthy

Endpoint: http://127.0.0.1:61844/healthy

- **unverified** Real paid fulfillment
- **unverified** On-chain settlement
- **unverified** No charge on upstream failure
- **unverified** Long-term availability

### overpriced

Endpoint: http://127.0.0.1:61844/overpriced

- **fail** unsigned/option-1-amount: Integer amount must exactly match the configured price
- **fail** unsigned/option-1-amount: Integer amount must exactly match the configured price
- **fail** unsigned/option-1-amount: Integer amount must exactly match the configured price
- **fail** malformed-payment/option-1-amount: Integer amount must exactly match the configured price
- **unverified** Real paid fulfillment
- **unverified** On-chain settlement
- **unverified** No charge on upstream failure
- **unverified** Long-term availability

### open

Endpoint: http://127.0.0.1:61844/open

- **fail** billing-stability: Unsigned samples must advertise identical billing terms
- **fail** unsigned/payment-gate: Unsigned request must return 402
- **fail** unsigned/challenge-decode: PAYMENT-REQUIRED is missing or invalid base64 JSON
- **fail** unsigned/payment-gate: Unsigned request must return 402
- **fail** unsigned/challenge-decode: PAYMENT-REQUIRED is missing or invalid base64 JSON
- **fail** unsigned/payment-gate: Unsigned request must return 402
- **fail** unsigned/challenge-decode: PAYMENT-REQUIRED is missing or invalid base64 JSON
- **fail** malformed-payment/payment-gate: Malformed payment must be rejected with 402
- **fail** malformed-payment/challenge-decode: PAYMENT-REQUIRED is missing or invalid base64 JSON
- **unverified** Real paid fulfillment
- **unverified** On-chain settlement
- **unverified** No charge on upstream failure
- **unverified** Long-term availability

### drifting

Endpoint: http://127.0.0.1:61844/drifting

- **fail** billing-stability: Unsigned samples must advertise identical billing terms
- **fail** unsigned/option-1-amount: Integer amount must exactly match the configured price
- **fail** unsigned/option-1-amount: Integer amount must exactly match the configured price
- **fail** malformed-payment/option-1-amount: Integer amount must exactly match the configured price
- **unverified** Real paid fulfillment
- **unverified** On-chain settlement
- **unverified** No charge on upstream failure
- **unverified** Long-term availability
