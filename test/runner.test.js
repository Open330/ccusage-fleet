import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildCcusageArgs,
  buildHostCommand,
  shellQuote,
  spawnCapture,
  TELEMETRY_OPT_OUT_ENV,
} from '../src/runner.js';

const settings = {
  ccusageVersion: '20.0.17',
  command: 'daily',
  noCost: false,
  offline: true,
  sshConnectTimeoutSeconds: 10,
  timezone: 'Asia/Seoul',
};

test('builds a consistent remote command', () => {
  const command = buildHostCommand({ name: 'rtzr', target: 'rtzr', type: 'ssh' }, settings);
  assert.equal(command.command, 'ssh');
  assert.ok(command.args.includes('BatchMode=yes'));
  assert.match(command.args.at(-1), /ccusage@20\.0\.17/);
  assert.match(command.args.at(-1), /Asia\/Seoul/);
  assert.match(command.args.at(-1), /command -v npx/);
  assert.match(command.args.at(-1), /SHELL/);
});

test('forwards supported ccusage flags', () => {
  const args = buildCcusageArgs({ ...settings, noCost: true, since: '2026-07-01', until: '2026-07-15' });
  assert.deepEqual(args.slice(0, 4), ['daily', '--json', '--by-agent', '--no-color']);
  assert.ok(args.includes('--offline'));
  assert.ok(args.includes('--no-cost'));
});

test('forwards weekly and monthly report commands', () => {
  assert.equal(buildCcusageArgs({ ...settings, command: 'weekly' })[0], 'weekly');
  assert.equal(buildCcusageArgs({ ...settings, command: 'monthly' })[0], 'monthly');
});

test('opts out of ccusage telemetry in the remote command', () => {
  const remote = buildHostCommand({ name: 'rtzr', target: 'rtzr', type: 'ssh' }, settings).args.at(-1);
  // Both the direct branch and the login-shell fallback must carry the opt-out.
  const [direct, fallback] = remote.split('else');
  for (const branch of [direct, fallback]) {
    assert.match(branch, /env.*CCUSAGE_TELEMETRY_DISABLED=1.*DO_NOT_TRACK=1.*npx/);
  }
});

test('opts out of ccusage telemetry in the local child environment', async () => {
  const script = `process.stdout.write(JSON.stringify({ a: process.env.CCUSAGE_TELEMETRY_DISABLED, b: process.env.DO_NOT_TRACK }))`;
  const result = await spawnCapture(process.execPath, ['-e', script], 10000);
  assert.deepEqual(JSON.parse(result.stdout), {
    a: TELEMETRY_OPT_OUT_ENV.CCUSAGE_TELEMETRY_DISABLED,
    b: TELEMETRY_OPT_OUT_ENV.DO_NOT_TRACK,
  });
});

test('quotes remote shell arguments', () => {
  assert.equal(shellQuote("a'b"), "'a'\\''b'");
});
