'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isDeepStrictEqual } = require('node:util');
const P = 'loop-record-chatgpt-refresh-outcome';

function observe(mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-review-auth-'));
  try {
    const source = path.join(dir, 'main.go');
    const binary = path.join(dir, 'observe');
    fs.copyFileSync(path.join(__dirname, P + '__driver/auth_test.go.txt'), source);
    const build = spawnSync('go', ['build', '-o', binary, source], { encoding: 'utf8', timeout: 100000 });
    assert.ok(!build.error && build.status === 0, `go build review auth observer failed: ${build.error?.code ?? build.status}\n${build.stderr ?? ''}`);
    const r = spawnSync(binary, [mode], { encoding: 'utf8', timeout: 10000 });
    const label = `review auth observer (${mode}; status ${r.status}, signal ${r.signal}, error ${r.error?.code ?? 'none'})`;
    assert.ok(!r.error && r.status === 0, label);
    assert.ok(r.stdout.trim(), `${label}; no observation`);
    return { label, observation: JSON.parse(r.stdout) };
  } finally {
    fs.rmSync(dir, { force: true, recursive: true });
  }
}

function assertEvidence({ label, observation }, expected) {
  assert.equal(observation.secret_free, true, `${label}; diagnostics exposed a credential or raw provider data`);
  assert.equal(observation.route_ok, true, `${label}; provider, request configuration, or OAuth wire changed`);
  assert.equal(observation.render_matches, true, `${label}; failure output disagrees with retained diagnostics`);
  const keys = new Set([...Object.keys(expected), ...Object.keys(observation.data)]);
  for (const key of keys) {
    const matches = Object.hasOwn(expected, key) && Object.hasOwn(observation.data, key) && isDeepStrictEqual(observation.data[key], expected[key]);
    assert.ok(matches, `${label}; wrong ${key === 'attempts' ? 'attempts (authentication snapshots)' : key}`);
  }
}

if (require.main === module) {
  const mode = process.argv[2];
  const r = observe(mode === 'bad' ? 'qualify-leak' : 'fresh');
  const baseline = { token_posts: 0, bearers: ['saved'], saved: 'unchanged', completed: true };
  if (mode === 'good') {
    assert.equal(r.observation.data.attempts.length, 1, `${r.label}; expected one observed inference request`);
    delete r.observation.data.attempts;
  }
  try {
    assertEvidence(r, baseline);
  } catch (err) {
    if (mode !== 'bad' || !err.message.includes('diagnostics exposed a credential or raw provider data')) throw err;
    console.log('rejected secret-bearing evidence');
    process.exit(7);
  }
  assert.equal(mode, 'good', `${r.label}; bad evidence was accepted`);
  console.log('accepted actual fixture evidence');
} else {
  const { When, Then } = require('@cucumber/cucumber');
  When(P + ': I run native Review authentication with {string}', { timeout: 115000 }, function (mode) {
    this.loopAuthObservation = observe(mode);
  });
  Then(P + ': the retained authentication evidence matches', function (body) {
    assertEvidence(this.loopAuthObservation, JSON.parse(body));
  });
}
