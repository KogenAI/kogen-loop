'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const slug = 'loop-chatgpt-check-login-without-model';
const root = path.resolve(__dirname, '../..');
const test = 'TestCheckLoginContract';
const cases = {
  Fresh: ['Fresh'], Near: ['Near59', 'Near60'], Rejected: ['Rejected'], Missing: ['Missing'],
  Preflight: ['UnknownProvider', 'InvalidSeam', 'MissingBaseURL', 'InvalidBudget', 'SpentBudget'],
};
const prefix = 'CHECK_LOGIN ';

function judge(fixture, expected, proofFiles = {}) {
  const names = cases[fixture];
  const outcomes = Object.fromEntries(names.map(name => [name, fixture === 'Preflight' ? expected[name] : expected]));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-login-'));
  try {
    // Supply the acceptance fixture ourselves. Do not select or rely on any tests added by Build.
    const Replace = {
      'provider/check_login_contract_test.go': path.join(__dirname, `${slug}__driver/check_test.go.txt`),
    };
    for (const [file, source] of Object.entries(proofFiles)) {
      const backing = path.join(dir, path.basename(file));
      fs.writeFileSync(backing, source);
      Replace[file] = backing;
    }
    const overlay = path.join(dir, 'overlay.json');
    fs.writeFileSync(overlay, JSON.stringify({ Replace }));
    const desc = 'go test ./provider -overlay <fixture> -count=1 -json';
    const result = spawnSync('go', ['test', './provider', '-overlay', overlay, '-count=1', '-json'], {
      cwd: root, encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, KOGEN_CHECK_LOGIN_TEST_EXPECTED: JSON.stringify(outcomes) },
    });
    const run = `${desc}: ${test} for ${names.join(', ')}; exit ${result.status}; ${result.error || result.signal || ''}`;
    assert.ok(result.status === 0 || result.status === 1, `${run}\n${result.stderr}`);
    const events = (result.stdout || '').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    for (const name of names) {
      const fullName = `${test}/${name}`;
      const records = events.filter(event => event.Test === fullName);
      const outputs = records.filter(event => event.Action === 'output' && event.Output.startsWith(prefix));
      const actions = records.map(event => event.Action).join(', ') || 'absent';
      assert.strictEqual(outputs.length, 1, `${run}\n${fullName} emitted ${outputs.length} login observations; actions: ${actions}\n${(result.stdout || '').slice(-6000)}\n${result.stderr}`);
      const observed = JSON.parse(outputs[0].Output.slice(prefix.length));
      const label = `${run}\n${fullName} ran and reported ${JSON.stringify(observed)}; actions: ${actions}`;
      const wanted = outcomes[name];
      for (const key of Object.keys(wanted)) {
        assert.strictEqual(observed[key], wanted[key], `${label}; wrong ${key}`);
      }
      assert.strictEqual(records.filter(event => event.Action === 'pass').length, 1,
        `${label}; expected exactly one pass`);
    }
    const failed = events.filter(event => event.Action === 'fail').map(event => event.Test || event.Package);
    assert.strictEqual(result.status, 0, `${run}\nfailed: ${failed.join(', ')}\n${result.stderr}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) {
  // Qualify this observer on real refresh output with and without persistence.
  const proof = JSON.parse(fs.readFileSync(path.join(root, '.kogen/intents', slug, 'controls.json'), 'utf8'));
  const bad = process.argv[2] === 'bad';
  const files = { ...proof.correct.files, ...(bad ? proof.wrong.find(wrong => wrong.name === 'refresh without saving').files : {}) };
  try {
    judge('Near', { error: '', exit: 0, auth_requests: 1, refresh_requests: 1, model_requests: 0, saved_access: 'rotated-access' }, files);
    console.log('observer accepted successful refresh');
  } catch (err) {
    if (!bad || err.actual !== 'fake-access-token' || err.expected !== 'rotated-access') throw err;
    console.log('observer rejected stale saved token after successful refresh');
    process.exitCode = 1;
  }
} else {
  const { Given, Then } = require('@cucumber/cucumber');
  for (const setup of [
    'has a saved ChatGPT login expiring in more than 60 seconds',
    'has a saved ChatGPT login expiring within 60 seconds and a successful refresh reply',
    'has a saved ChatGPT login due for refresh and an invalid_grant reply',
    'has no saved ChatGPT login',
    'checks unknown providers, invalid seams, missing base URLs, invalid budgets, and a lowered budget spent during refresh',
  ]) {
    Given(`${slug}: the {string} loopback fixture ${setup}`, function (fixture) {
      this.checkLoginFixture = fixture;
    });
  }
  Then(`${slug}: go test reports the expected CheckLogin outcome`, { timeout: 110000 }, function (expected) {
    judge(this.checkLoginFixture, JSON.parse(expected));
  });
}
