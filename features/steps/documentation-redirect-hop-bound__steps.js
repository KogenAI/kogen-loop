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
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'documentation-redirect-hop-bound-'));
    fs.writeFileSync(path.join(tmp, 'overlay.json'), JSON.stringify({Replace: {
      [path.join(dir.stdout.trim(), 'zz_documentation_redirect_hop_bound_driver_test.go')]: path.resolve('features/steps/documentation-redirect-hop-bound__driver/driver_test.go.txt')
    }}));
  }
  return path.join(tmp, 'overlay.json');
}

function walk(world, redirects, offOrigin) {
  const args = ['test', '-overlay', overlay(), './tools', '-run', '^TestDocumentationRedirectHopBoundDriver$', '-count=1', '-v', '-timeout=90s'];
  const env = {...process.env, DRH_REDIRECTS: String(redirects), DRH_OFF_ORIGIN: offOrigin ? '1' : '0'};
  const r = spawnSync('go', args, {env, encoding: 'utf8', timeout: 100000, maxBuffer: 16 * 1024 * 1024});
  const detail = `command: go ${args.join(' ')} (DRH_REDIRECTS=${redirects} DRH_OFF_ORIGIN=${env.DRH_OFF_ORIGIN}); status ${r.status}; error ${r.error || 'none'}\n${r.stdout}\n${r.stderr}`;
  assert.ok(!r.error, detail);
  assert.equal(r.status, 0, detail);
  assert.ok(/--- PASS: TestDocumentationRedirectHopBoundDriver /.test(r.stdout), 'TestDocumentationRedirectHopBoundDriver did not run and pass: ' + detail);
  const lines = r.stdout.split('\n').filter(l => l.startsWith('DRH '));
  assert.equal(lines.length, 1, 'expected one DRH line: ' + detail);
  world.drh = JSON.parse(lines[0].slice(4));
  assert.equal(world.drh.redirects, redirects, 'driver walked a different chain');
}

Given('documentation-redirect-hop-bound: the documentation tool is available', function () {
  assert.ok(fs.existsSync('tools/documentation.go'), 'tools/documentation.go is missing');
});

When('documentation-redirect-hop-bound: a pinned-origin fetch walks a chain of {int} same-origin redirects', {timeout: 110000}, function (n) {
  walk(this, n, false);
});

When('documentation-redirect-hop-bound: a pinned-origin fetch walks a chain of {int} same-origin redirects whose last hop redirects to a different origin', {timeout: 110000}, function (n) {
  walk(this, n, true);
});

Then('documentation-redirect-hop-bound: the fetch reaches the final response {string}', function (body) {
  assert.deepEqual({status: this.drh.status, body: this.drh.body}, {status: 'retrieved', body}, JSON.stringify(this.drh));
});

Then('documentation-redirect-hop-bound: the fetch is unsupported with an empty body', function () {
  assert.deepEqual({status: this.drh.status, body: this.drh.body}, {status: 'unsupported', body: ''}, JSON.stringify(this.drh));
});

Then('documentation-redirect-hop-bound: the pinned origin received exactly {int} requests', function (n) {
  assert.equal(this.drh.pinnedRequests, n, JSON.stringify(this.drh));
});

Then('documentation-redirect-hop-bound: the different origin received no request', function () {
  assert.equal(this.drh.otherRequests, 0, JSON.stringify(this.drh));
});
