import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { startFixture, challenge, recipient } from '../examples/fixture.js';
import { validateTarget, tokenUnits, decodeChallenge, assessChallenge, inspectTarget, markdownReport, requestEvidence } from '../src/inspector.js';

const target = validateTarget({ name: 'service-test', url: 'https://example.com/v1/read', network: 'eip155:2368', priceUsd: '0.001', payTo: recipient });

test('integer pricing avoids floating point loss', () => {
  assert.equal(tokenUnits('0.001', 18), '1000000000000000');
  assert.equal(tokenUnits('0.000001', 6), '1');
  assert.equal(tokenUnits('99999999999999.123456', 18), '99999999999999123456000000000000');
  for (const p of ['0', '-1', '1e-3', '0.0000001', 0.001]) assert.throws(() => tokenUnits(p, 18));
});
test('configuration rejects non-HTTPS, userinfo, bad wallets, and unknown chains', () => {
  for (const patch of [{ url: 'http://example.com' }, { url: 'https://user:secret@example.com' }, { network: 'eip155:1' }, { payTo: '0x' + '0'.repeat(40) }, { name: '<script>' }]) assert.throws(() => validateTarget({ ...target, ...patch }));
  assert.throws(() => validateTarget({ ...target, url: 'http://192.168.0.1' }, { allowLocal: true }));
});
test('decoder rejects missing, malformed, oversized and non-object challenges', () => {
  for (const value of [null, '', '!!!', 'a'.repeat(25000), Buffer.from('[]').toString('base64'), Buffer.from('null').toString('base64')]) assert.throws(() => decodeChallenge(value));
  assert.equal(decodeChallenge(Buffer.from(JSON.stringify(challenge(target.url))).toString('base64')).x402Version, 2);
});
test('correct challenge passes all semantic checks', () => {
  assert.ok(assessChallenge(challenge(target.url), target).checks.every(c => c.status === 'pass'));
});
for (const [key, value, check] of [
  ['amount', '2000000000000000', 'amount'], ['payTo', '0x2222222222222222222222222222222222222222', 'recipient'],
  ['asset', '0x2222222222222222222222222222222222222222', 'asset'], ['maxTimeoutSeconds', -1, 'timeout'],
  ['extra', { name: 'wrong', version: '2' }, 'domain'],
]) test(`detect incorrect ${check}`, () => {
  const valueChallenge = challenge(target.url);
  valueChallenge.accepts[0][key] = value;
  assert.equal(assessChallenge(valueChallenge, target).checks.find(c => c.id.endsWith(`-${check}`)).status, 'fail');
});
test('version, resource and unsupported network are rejected', () => {
  const c = challenge('https://wrong.example'); c.x402Version = 1; c.accepts[0].network = 'eip155:1';
  const checks = assessChallenge(c, target).checks;
  for (const id of ['x402-version', 'resource-url', 'kite-exact-option']) assert.equal(checks.find(c => c.id === id).status, 'fail');
});
test('fingerprint ignores order but notices billing changes', () => {
  const c = challenge(target.url); c.accepts.push({ ...c.accepts[0], amount: '3000' });
  const before = assessChallenge(c, target).fingerprint;
  c.accepts.reverse(); assert.equal(assessChallenge(c, target).fingerprint, before);
  c.accepts[0].amount = '4000'; assert.notEqual(assessChallenge(c, target).fingerprint, before);
});
test('bounded response prevents unbounded evidence reads', async () => {
  await assert.rejects(requestEvidence(target.url, { fetchImpl: async () => new Response('x'.repeat(65537), { status: 402 }) }), /64 KiB/);
});
test('HTTP integration classifies healthy, wrong-price, open, drifting and redirect endpoints', async t => {
  const fixture = await startFixture(); t.after(fixture.close);
  for (const [name, verdict] of [['healthy', 'partial'], ['overpriced', 'fail'], ['open', 'fail'], ['drifting', 'fail'], ['redirect', 'fail']]) {
    const input = validateTarget({ ...target, name, url: `${fixture.base}/${name}` }, { allowLocal: true });
    const report = await inspectTarget(input, { intervalMs: 0 });
    assert.equal(report.verdict, verdict, name);
    assert.equal(report.observations.length, 4);
    assert.equal(report.unverified.length, 4);
    if (name === 'healthy') assert.equal(report.observedUnsigned402Ratio, 1);
    if (name === 'redirect') assert.ok(report.observations.every(o => o.httpStatus === 302));
  }
});
test('timeout produces failed evidence instead of hanging', async t => {
  const fixture = await startFixture(); t.after(fixture.close);
  const input = validateTarget({ ...target, url: `${fixture.base}/slow` }, { allowLocal: true });
  const report = await inspectTarget(input, { samples: 1, timeoutMs: 100, intervalMs: 0 });
  assert.equal(report.verdict, 'fail');
  assert.ok(report.observations.every(o => o.checks[0].id === 'reachable'));
});
test('single sample cannot claim price stability; report excludes query secrets and raw bodies', async () => {
  const input = { ...target, url: target.url + '?token=TOP_SECRET' };
  const fetchImpl = async () => new Response('SECRET_BODY', { status: 402, headers: { 'payment-required': Buffer.from(JSON.stringify(challenge(input.url))).toString('base64') } });
  const report = await inspectTarget(input, { samples: 1, intervalMs: 0, fetchImpl });
  assert.equal(report.checks[0].status, 'unverified');
  assert.equal(report.verdict, 'partial');
  assert.doesNotMatch(JSON.stringify(report), /TOP_SECRET|SECRET_BODY/);
  assert.match(markdownReport({ generatedAt: 'test', results: [report] }), /unverified/);
});
const runCli = args => new Promise(resolve => {
  const child = spawn(process.execPath, ['src/cli.js', ...args]);
  let stdout = ''; let stderr = '';
  child.stdout.on('data', c => { stdout += c; });
  child.stderr.on('data', c => { stderr += c; });
  child.on('close', code => resolve({ code, stdout, stderr }));
});
test('CLI produces reports and reliable exit codes', async t => {
  const fixture = await startFixture(); t.after(fixture.close);
  const dir = await mkdtemp(join(tmpdir(), 'kite-inspector-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const config = join(dir, 'targets.json');
  await writeFile(config, JSON.stringify([{ ...target, name: 'healthy', url: `${fixture.base}/healthy` }]));
  const out = join(dir, 'report.json');
  const healthy = await runCli(['inspect', config, '--out', out, '--allow-local', '--samples', '1', '--interval-ms', '0']);
  assert.equal(healthy.code, 0, healthy.stderr);
  const written = JSON.parse(await readFile(out, 'utf8'));
  assert.equal(written.results[0].verdict, 'partial');
  assert.ok((await readdir(dir)).includes('report.json'));
  await writeFile(config, JSON.stringify([{ ...target, name: 'open', url: `${fixture.base}/open` }]));
  const failing = await runCli(['inspect', config, '--out', out, '--allow-local', '--samples', '1', '--interval-ms', '0']);
  assert.equal(failing.code, 1, failing.stderr);
  await writeFile(config, JSON.stringify([{ ...target, url: 'http://example.com' }]));
  const invalid = await runCli(['inspect', config, '--out', out]);
  assert.equal(invalid.code, 2);
  assert.match(invalid.stderr, /https/i);
});
