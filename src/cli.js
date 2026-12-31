import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { validateTarget, inspectTarget, markdownReport } from './inspector.js';

try {
  const { values } = parseArgs({ options: {
    config: { type: 'string' }, out: { type: 'string', default: 'reports' },
    samples: { type: 'string', default: '3' }, 'timeout-ms': { type: 'string', default: '5000' },
    'allow-local': { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
  } });
  if (values.help) {
    console.log('node src/cli.js --config targets.json [--out reports] [--samples 3] [--timeout-ms 5000] [--allow-local]\nExit 0: protocol checks passed, paid behavior unverified; 1: failed checks; 2: configuration/runtime error.');
  } else {
    if (!values.config) throw new Error('--config is required');
    const samples = Number(values.samples);
    if (!Number.isInteger(samples) || samples < 1 || samples > 20) throw new Error('--samples must be an integer between 1 and 20');
    const timeoutMs = Number(values['timeout-ms']);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('--timeout-ms must be a positive number');
    const input = JSON.parse(await readFile(values.config, 'utf8'));
    if (!Array.isArray(input.targets) || !input.targets.length || input.targets.length > 20) throw new Error('Config must contain 1–20 targets');
    const targets = input.targets.map(t => validateTarget(t, { allowLocal: values['allow-local'] }));
    if (new Set(targets.map(t => t.name)).size !== targets.length) throw new Error('Target names must be unique');
    const results = [];
    for (const target of targets) results.push(await inspectTarget(target, { samples, timeoutMs }));
    const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), mode: 'unsigned-and-malformed-only', results };
    const directory = resolve(values.out);
    await mkdir(directory, { recursive: true });
    const stem = `inspection-${Date.now()}-${process.pid}`;
    for (const [extension, content] of [['json', JSON.stringify(report, null, 2) + '\n'], ['md', markdownReport(report) + '\n']]) {
      const path = join(directory, `${stem}.${extension}`);
      await writeFile(`${path}.tmp`, content, { flag: 'wx' });
      await rename(`${path}.tmp`, path);
      console.log(path);
    }
    process.exitCode = results.some(r => r.verdict === 'fail') ? 1 : 0;
  }
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON or command arguments' : error.message);
  process.exitCode = 2;
}
