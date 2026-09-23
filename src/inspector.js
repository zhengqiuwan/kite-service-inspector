import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Network metadata: https://github.com/gokite-ai/kite-x402-services
export const CHAINS = {
  'eip155:2368': { asset: '0x38129cf4CE5E183eFF248F42A7D345Bb1B47621A', decimals: 18, name: 'pieUSD', version: '1' },
  'eip155:2366': { asset: '0x7aB6f3ed87C42eF0aDb67Ed95090f8bF5240149e', decimals: 6, name: 'Bridged USDC (Kite AI)', version: '2' },
};
const address = value => typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0{40}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const equalAddress = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const hash = text => createHash('sha256').update(text).digest('hex');

export function tokenUnits(price, decimals) {
  if (typeof price !== 'string' || !/^(0|[1-9]\d*)(\.\d{1,6})?$/.test(price)) throw new Error('priceUsd must be a decimal string with at most 6 fractional digits');
  const [whole, fraction = ''] = price.split('.');
  const amount = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (amount <= 0n) throw new Error('priceUsd must be positive');
  return amount.toString();
}

export function validateTarget(input, { allowLocal = false } = {}) {
  if (!object(input) || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(input.name ?? '')) throw new Error('Target name must be 2–64 lowercase letters, digits or hyphens');
  if (typeof input.url !== 'string' || input.url.length > 4096) throw new Error('Target URL is required (max 4096 characters)');
  const url = new URL(input.url);
  if (url.username || url.password || url.hash) throw new Error('Do not put credentials or fragments in target URLs');
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(allowLocal && local && url.protocol === 'http:')) throw new Error('HTTPS is required; --allow-local permits loopback HTTP fixtures only');
  if (!CHAINS[input.network]) throw new Error('network must be eip155:2368 or eip155:2366');
  if (!address(input.payTo)) throw new Error('payTo must be a non-zero EVM address');
  const amount = tokenUnits(input.priceUsd, CHAINS[input.network].decimals);
  return { name: input.name, url: url.href, network: input.network, payTo: input.payTo, priceUsd: input.priceUsd, amount };
}

export function decodeChallenge(encoded) {
  if (typeof encoded !== 'string' || !encoded || encoded.length > 24_000 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error('Missing, oversized or malformed PAYMENT-REQUIRED base64');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded) throw new Error('Non-canonical base64');
  const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!object(value)) throw new Error('Payment challenge must be a JSON object');
  return value;
}

export function assessChallenge(challenge, target) {
  const checks = [];
  const check = (id, ok, detail) => checks.push({ id, status: ok ? 'pass' : 'fail', detail });
  check('x402-version', challenge.x402Version === 2, 'x402Version must equal 2');
  check('resource-url', object(challenge.resource) && challenge.resource.url === target.url, 'Resource URL must match the exact requested URL');
  const accepts = challenge.accepts;
  check('payment-options', Array.isArray(accepts) && accepts.length > 0 && accepts.length <= 20, 'Must advertise 1–20 payment options');
  if (!Array.isArray(accepts) || accepts.length === 0 || accepts.length > 20) return { checks, fingerprint: null };
  const matching = accepts.filter(a => object(a) && a.scheme === 'exact' && a.network === target.network);
  check('kite-exact-option', matching.length > 0, 'Must offer exact payment on the expected Kite network');
  const chain = CHAINS[target.network];
  for (const [i, a] of matching.entries()) {
    const prefix = `option-${i + 1}`;
    check(`${prefix}-asset`, equalAddress(a.asset, chain.asset), 'Asset must match the official Kite token');
    check(`${prefix}-recipient`, address(a.payTo) && equalAddress(a.payTo, target.payTo), 'Recipient must match the configured service owner');
    check(`${prefix}-amount`, typeof a.amount === 'string' && a.amount === target.amount, 'Integer amount must exactly match the configured price');
    check(`${prefix}-timeout`, Number.isInteger(a.maxTimeoutSeconds) && a.maxTimeoutSeconds > 0 && a.maxTimeoutSeconds <= 3600, 'Authorization timeout must be 1–3600 seconds (inspector policy)');
    check(`${prefix}-domain`, object(a.extra) && a.extra.name === chain.name && a.extra.version === chain.version, 'EIP-712 token domain must match official network metadata');
  }
  // Only billing terms are compared; per-request nonces/extensions must not cause drift alerts.
  const normalized = accepts.map(a => object(a) ? [a.scheme, a.network, String(a.asset).toLowerCase(), a.amount, String(a.payTo).toLowerCase(), a.maxTimeoutSeconds, a.extra?.name, a.extra?.version] : ['invalid']);
  normalized.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return { checks, fingerprint: hash(JSON.stringify(normalized)) };
}

export async function requestEvidence(url, { malformed = false, timeoutMs = 5000, fetchImpl = fetch } = {}) {
  const started = performance.now();
  const response = await fetchImpl(url, {
    method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json', 'User-Agent': 'KiteServiceInspector/0.1', ...(malformed ? { 'PAYMENT-SIGNATURE': 'invalid-not-a-payment' } : {}) },
  });
  const header = response.headers.get('payment-required');
  // Consume a bounded stream, then hash it. Do not publish response bodies or query secrets.
  const reader = response.body?.getReader();
  const chunks = [];
  let size = 0;
  try {
    if (reader) for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) throw new Error('Response body exceeds 64 KiB inspection limit');
      chunks.push(Buffer.from(value));
    }
  } finally { if (reader) await reader.cancel().catch(() => {}); }
  return {
    httpStatus: response.status, durationMs: Math.round(performance.now() - started),
    paymentRequired: header,
    bodyBytes: size, bodySha256: hash(Buffer.concat(chunks)),
    challengeSha256: header ? hash(header) : null,
  };
}

export function safeUrl(value) {
  const url = new URL(value);
  return `${url.origin}${url.pathname}${url.search ? '?[query-redacted]' : ''}`;
}

export async function inspectTarget(target, { samples = 3, timeoutMs = 5000, intervalMs = 200, fetchImpl = fetch } = {}) {
  if (!Number.isInteger(samples) || samples < 1 || samples > 10) throw new Error('samples must be 1–10');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) throw new Error('timeoutMs must be 100–30000');
  if (!Number.isInteger(intervalMs) || intervalMs < 0 || intervalMs > 60000) throw new Error('intervalMs must be 0–60000');
  const observations = [];
  const fingerprints = [];
  for (let i = 0; i <= samples; i++) {
    const malformed = i === samples;
    const observation = { probe: malformed ? 'malformed-payment' : 'unsigned', at: new Date().toISOString(), checks: [] };
    try {
      const evidence = await requestEvidence(target.url, { malformed, timeoutMs, fetchImpl });
      const { paymentRequired, ...safeEvidence } = evidence;
      Object.assign(observation, safeEvidence);
      observation.checks.push({ id: 'payment-gate', status: evidence.httpStatus === 402 ? 'pass' : 'fail', detail: malformed ? 'Malformed payment must be rejected with 402' : 'Unsigned request must return 402' });
      try {
        const decoded = decodeChallenge(paymentRequired);
        const { checks, fingerprint } = assessChallenge(decoded, target);
        observation.checks.push(...checks);
        if (!malformed && fingerprint) fingerprints.push(fingerprint);
      } catch {
        observation.checks.push({ id: 'challenge-decode', status: 'fail', detail: 'PAYMENT-REQUIRED is missing or invalid base64 JSON' });
      }
    } catch {
      // Error messages from transports may contain credentials or sensitive URLs.
      observation.checks.push({ id: 'reachable', status: 'fail', detail: 'Network, timeout, TLS, or response-size failure; inspect locally for details' });
    }
    observations.push(observation);
    if (i < samples && intervalMs) await delay(intervalMs);
  }
  const stable = samples >= 2 && fingerprints.length === samples && new Set(fingerprints).size === 1;
  const checks = [{ id: 'billing-stability', status: samples < 2 ? 'unverified' : stable ? 'pass' : 'fail', detail: 'Unsigned samples must advertise identical billing terms' }];
  const failed = [...checks, ...observations.flatMap(o => o.checks)].some(c => c.status === 'fail');
  const timings = observations.filter(o => o.probe === 'unsigned' && o.durationMs !== undefined).map(o => o.durationMs).sort((a, b) => a - b);
  return {
    name: target.name, endpoint: safeUrl(target.url), endpointSha256: hash(target.url),
    expected: { network: target.network, payTo: target.payTo, priceUsd: target.priceUsd, amount: target.amount },
    verdict: failed ? 'fail' : 'partial', checks, observations,
    observedUnsigned402Ratio: observations.filter(o => o.probe === 'unsigned' && o.httpStatus === 402).length / samples,
    p95LatencyMs: timings.length ? timings[Math.ceil(timings.length * .95) - 1] : null,
    unverified: ['Real paid fulfillment', 'On-chain settlement', 'No charge on upstream failure', 'Long-term availability'],
  };
}

export function markdownReport(report) {
  const escape = s => String(s).replace(/[|<>\r\n]/g, ' ');
  const rows = report.results.map(r => `| ${escape(r.name)} | ${r.verdict} | ${(r.observedUnsigned402Ratio * 100).toFixed(0)}% | ${r.p95LatencyMs ?? 'n/a'} |`);
  const details = report.results.flatMap(r => [
    `### ${r.name}`, '', `Endpoint: ${escape(r.endpoint)}`, '',
    ...[...r.checks, ...r.observations.flatMap(o => o.checks.map(c => ({...c, id: `${o.probe}/${c.id}`})))].filter(c => c.status !== 'pass').map(c => `- **${c.status}** ${c.id}: ${c.detail}`),
    ...r.unverified.map(item => `- **unverified** ${item}`), '',
  ]);
  return ['# Kite Service Inspector report', '', `Generated: ${report.generatedAt}`, '',
    '**Scope:** unsigned requests and malformed-payment rejection only. A partial verdict is not admission approval.', '',
    '| Service | Verdict | Unsigned 402 rate | p95 ms |', '| --- | --- | --- | --- |', ...rows, '', ...details].join('\n');
}
