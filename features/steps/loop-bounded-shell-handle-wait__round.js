'use strict';
const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function observe(rows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-wait-'));
  try {
    const binary = path.join(dir, 'round');
    execFileSync('go', ['build', '-o', binary, './features/steps/loop-bounded-shell-handle-wait__driver'], {timeout: 75000});
    for (const {mode, requests, starts, waits, advertised} of rows) {
      const run = spawnSync(binary, [mode], {encoding: 'utf8', timeout: 15000});
      if (run.error) throw run.error;
      if (run.status !== 0) {
        const violation = /^panic: ([^\n]+)\n/.exec(run.stderr);
        if (violation && run.stderr.includes('main.check(')) assert.fail(`${mode}: panic: ${violation[1]}`);
        throw new Error(`${mode}: driver exited ${run.status}: ${run.stderr}`);
      }
      const report = JSON.parse(run.stdout);
      const expected = waits.split(',');
      assert.equal(report.waits.length, expected.length, `${mode}: number of waits`);
      expected.forEach((value, i) => {
        if (value === 'extended') assert.ok(report.waits[i] > 30, `${mode}: retrieval must exceed the default`);
        else assert.equal(report.waits[i], Number(value), `${mode}: selected wait`);
      });
      assert.equal(report.requests, Number(requests), `${mode}: provider requests`);
      assert.equal(report.starts, Number(starts), `${mode}: process starts`);
      if (advertised !== '-') assert.equal(report.advertised, advertised === 'yes', `${mode}: shell definition`);
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
}
if (require.main === module) {
  observe([JSON.parse(process.argv[2])]);
} else {
  const {Then} = require('@cucumber/cucumber');
  Then('loop-bounded-shell-handle-wait: the hooked transcripts match:', {timeout: 120000}, function(table) { observe(table.hashes()); });
}
