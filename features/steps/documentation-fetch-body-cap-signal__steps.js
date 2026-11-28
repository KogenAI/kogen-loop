'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {Given, When, Then} = require('@cucumber/cucumber');

let tmp;
function overlay() {
  if (!tmp) {
    const dir = spawnSync('go', ['list', '-f', '{{.Dir}}', './tools'], {encoding: 'utf8'});
    assert.equal(dir.status, 0, 'go list ./tools failed: ' + dir.stdout + dir.stderr);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'documentation-fetch-body-cap-signal-'));
    fs.writeFileSync(path.join(tmp, 'overlay.json'), JSON.stringify({Replace: {
      [path.join(dir.stdout.trim(), 'zz_documentation_fetch_body_cap_signal_driver_test.go')]: path.resolve('features/steps/documentation-fetch-body-cap-signal__driver/driver_test.go.txt')
    }}));
  }
  return path.join(tmp, 'overlay.json');
}

function drive(world, which) {
  const args = ['test', '-overlay', overlay(), './tools', '-run', '^TestDocumentationFetchBodyCapSignalDriver$', '-count=1', '-v', '-timeout=90s'];
  const env = {...process.env, DFBC_CASE: which};
  const r = spawnSync('go', args, {env, encoding: 'utf8', timeout: 100000, maxBuffer: 16 * 1024 * 1024});
  const detail = `command: go ${args.join(' ')} (DFBC_CASE=${which}); status ${r.status}; error ${r.error || 'none'}\n${r.stdout}\n${r.stderr}`;
  assert.ok(!r.error, detail);
  assert.equal(r.status, 0, detail);
  assert.ok(/--- PASS: TestDocumentationFetchBodyCapSignalDriver /.test(r.stdout), 'TestDocumentationFetchBodyCapSignalDriver did not run and pass: ' + detail);
  const lines = r.stdout.split('\n').filter(l => l.startsWith('DFBC '));
  assert.equal(lines.length, 1, 'expected one DFBC line: ' + detail);
  world.dfbc = JSON.parse(lines[0].slice(5));
  assert.equal(world.dfbc.case, which, 'driver ran a different case');
}

const P = 'documentation-fetch-body-cap-signal: ';

Given(P + 'the documentation tool is available', function () {
  assert.ok(fs.existsSync('tools/documentation.go'), 'tools/documentation.go is missing');
});

When(P + 'a pinned-origin fetch reads a response with Content-Length 8388608 that is sent in full', {timeout: 110000}, function () {
  drive(this, 'framed-exact');
});

When(P + 'a pinned-origin fetch reads a response with Content-Length 8388609 whose server sends 8388608 bytes and then waits', {timeout: 110000}, function () {
  drive(this, 'framed-over');
});

When(P + 'a pinned-origin fetch reads a chunked response whose server sends 8388608 bytes and then waits', {timeout: 110000}, function () {
  drive(this, 'unframed-full');
});

When(P + 'a pinned-origin fetch reads a chunked response of 5000 bytes that ends normally', {timeout: 110000}, function () {
  drive(this, 'unframed-short');
});

When(P + 'a pinned-origin fetch reads a small response without a range', {timeout: 110000}, function () {
  drive(this, 'small');
});

When(P + 'a pinned-origin fetch reads a small response with offset 6', {timeout: 110000}, function () {
  drive(this, 'small-ranged');
});

When(P + 'a pinned-origin search is made', {timeout: 110000}, function () {
  drive(this, 'search');
});

// The fields a fetch or search result carried before this change. The completeness field is
// whatever single field a fetch result adds beyond them; its value is one of the three states.
const KNOWN = new Set(['operation', 'status', 'query', 'url', 'sources', 'body', 'untrusted', 'truncated', 'error', 'body_total', 'body_offset', 'next_offset']);
function added(world) {
  return Object.keys(world.dfbc.result).filter(k => !KNOWN.has(k));
}

Then(P + 'the fetch is retrieved', function () {
  assert.equal(this.dfbc.result.status, 'retrieved', JSON.stringify(this.dfbc));
});

Then(P + 'the fetch is retrieved and its added completeness field is {string}', function (state) {
  assert.equal(this.dfbc.result.status, 'retrieved', JSON.stringify(this.dfbc));
  const extra = added(this);
  assert.equal(extra.length, 1, 'expected exactly one added field, got [' + extra.join(', ') + ']: ' + JSON.stringify(this.dfbc));
  assert.equal(this.dfbc.result[extra[0]], state, JSON.stringify(this.dfbc));
});

Then(P + 'body_total is {int}', function (n) {
  assert.equal(this.dfbc.result.body_total, n, JSON.stringify(this.dfbc));
});

Then(P + 'the delivered result is truncated and at most 16384 bytes', function () {
  assert.equal(this.dfbc.result.truncated, true, JSON.stringify(this.dfbc));
  assert.ok(this.dfbc.outputBytes <= 16384, JSON.stringify(this.dfbc));
});

Then(P + 'the result apart from any added field is exactly', function (doc) {
  const want = JSON.parse(doc.replaceAll('BASE', this.dfbc.origin));
  const got = {...this.dfbc.result};
  for (const k of added(this)) delete got[k];
  assert.deepEqual(got, want, JSON.stringify(this.dfbc.result));
});

Then(P + 'the result is exactly', function (doc) {
  const want = JSON.parse(doc.replaceAll('BASE', this.dfbc.origin));
  assert.deepEqual(this.dfbc.result, want, JSON.stringify(this.dfbc.result));
});
