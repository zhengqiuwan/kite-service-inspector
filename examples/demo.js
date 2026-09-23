import { mkdir, writeFile } from 'node:fs/promises';
import { startFixture, recipient } from './fixture.js';
import { inspectTarget, validateTarget, markdownReport } from '../src/inspector.js';

const fixture = await startFixture();
try {
  const results = [];
  for (const name of ['healthy', 'overpriced', 'open', 'drifting']) {
    const target = validateTarget({ name, url: `${fixture.base}/${name}`, network: 'eip155:2368', priceUsd: '0.001', payTo: recipient }, { allowLocal: true });
    results.push(await inspectTarget(target, { intervalMs: 0 }));
  }
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), mode: 'LOCAL_FIXTURE_NO_REAL_SERVICE_OR_PAYMENT', results };
  await mkdir('reports', { recursive: true });
  await writeFile('reports/demo.json', JSON.stringify(report, null, 2) + '\n');
  await writeFile('reports/demo.md', '# LOCAL FIXTURE DEMONSTRATION\n\n' + markdownReport(report));
  console.log(markdownReport(report));
  console.log('\nReports saved to reports/demo.json and reports/demo.md. All endpoints are local fixtures.');
} finally { fixture.close(); }
