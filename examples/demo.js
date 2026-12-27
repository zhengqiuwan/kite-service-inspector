import { mkdir, writeFile } from 'node:fs/promises';
import { startFixture, recipient } from './fixture.js';
import { inspectTarget, validateTarget, markdownReport } from '../src/inspector.js';

const REPORT_DIR = 'reports';
const REPORT_JSON_PATH = `${REPORT_DIR}/demo.json`;
const REPORT_MD_PATH = `${REPORT_DIR}/demo.md`;

async function writeReports(report) {
  await mkdir(REPORT_DIR, { recursive: true });
  await writeFile(REPORT_JSON_PATH, JSON.stringify(report, null, 2) + '\n');
  await writeFile(REPORT_MD_PATH, '# LOCAL FIXTURE DEMONSTRATION\n\n' + markdownReport(report));
}

const fixture = await startFixture();
try {
  const results = [];
  for (const name of ['healthy', 'overpriced', 'open', 'drifting']) {
    const target = validateTarget({ name, url: `${fixture.base}/${name}`, network: 'eip155:2368', priceUsd: '0.001', payTo: recipient }, { allowLocal: true });
    results.push(await inspectTarget(target, { intervalMs: 0 }));
  }
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), mode: 'LOCAL_FIXTURE_NO_REAL_SERVICE_OR_PAYMENT', results };
  await writeReports(report);
  console.log(markdownReport(report));
  console.log(`\nReports saved to ${REPORT_JSON_PATH} and ${REPORT_MD_PATH}. All endpoints are local fixtures.`);
} finally { fixture.close(); }
