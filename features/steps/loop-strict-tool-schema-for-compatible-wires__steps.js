'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const slug = 'loop-strict-tool-schema-for-compatible-wires';
const dir = `.kogen/intents/${slug}`;
const driver = `features/steps/${slug}__driver/main.go`;
const route = {
  Responses: ['chatgpt', '/v1/responses'],
  'Chat Completions': ['openai-compatible', '/v1/chat/completions'],
  Messages: ['anthropic', '/v1/messages'],
};
const both = ['Responses', 'Chat Completions'];
const fallbackModel = 'fixture-strict-unsupported';

function capture(parameters, testCase, wires) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'strict-tools-'));
  try {
    const catalog = path.resolve('provider/profiles.json');
    const profiles = JSON.parse(fs.readFileSync(catalog, 'utf8'));
    // Use the real embedded profile reader, without claiming a live route is unsupported.
    for (const wire of both) {
      const provider = route[wire][0];
      assert.ok(!profiles.profiles.some(p => p.provider === provider && p.model === fallbackModel));
      profiles.profiles.push({id: `${provider}-fixture-strict`, provider, model: fallbackModel,
        settings: {stream: true, tools: 'auto', strict_tools: 'unsupported'}});
    }
    const profileFile = path.join(scratch, 'profiles.json');
    const overlay = path.join(scratch, 'overlay.json');
    const binary = path.join(scratch, 'observe');
    fs.writeFileSync(profileFile, JSON.stringify(profiles));
    fs.writeFileSync(overlay, JSON.stringify({Replace: {[catalog]: profileFile}}));
    execFileSync('go', ['build', '-overlay', overlay, '-o', binary, driver], {timeout: 65000});
    const input = structuredClone(parameters);
    if (testCase === 'optional') input.required = ['verdict'];
    if (testCase === 'open nested') delete input.properties.findings.items.additionalProperties;
    return Object.fromEntries(wires.map(Wire => [Wire, JSON.parse(execFileSync(binary, {
      timeout: 8000, input: JSON.stringify({Wire, Case: testCase, Parameters: input}), encoding: 'utf8',
    }))]));
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true});
  }
}

function checkedPost(o, wire) {
  assert.equal(o.RenderError, null, `${wire}: render failed`);
  assert.equal(o.Posts.length, 1, `${wire}: expected one captured request`);
  const p = o.Posts[0];
  assert.equal(p.Method, 'POST', wire);
  assert.equal(p.Path, route[wire][1], wire);
  assert.equal(o.RespondError?.Status, 400, `${wire}: the local capture sink's HTTP 400 was not observed`);
  const body = JSON.parse(p.Body);
  assert.deepEqual(o.Render, body, `${wire}: Render and actual POST differ`);
  return [body, p.Body];
}

function toolsOn(body, wire) {
  return wire === 'Chat Completions' ? body.tools.map(t => t.function) : body.tools;
}

function schemaOn(obs, parameters, strict, requireBuilder) {
  for (const wire of both) {
    const o = obs[wire];
    if (requireBuilder) assert.equal(o.Builder, true, `${wire}: no strict definition builder`);
    const [body] = checkedPost(o, wire);
    const def = {name: 'submit_review', description: 'Submit the review: verdict approve or changes, with findings.', parameters, strict};
    const expected = wire === 'Chat Completions' ? {type: 'function', function: def} : {type: 'function', ...def};
    assert.deepEqual(body.tools, [expected], `${wire}: submit_review schema or strict ${strict} on the wire`);
    assert.equal(o.Unchanged, true, `${wire}: rendering changed caller definitions`);
    assert.ok(!Object.hasOwn(body, 'parallel_tool_calls'), `${wire}: parallel tool-call controls changed`);
  }
}

function defaultsOn(obs, digests) {
  both.forEach((wire, i) => {
    const [body, raw] = checkedPost(obs[wire], wire);
    assert.deepEqual(toolsOn(body, wire).map(t => [t.name, t.strict]), [['shell', false], ['read_file', false]], `${wire}: default strict flags`);
    assert.equal(createHash('sha256').update(raw).digest('hex'), digests[i], `${wire}: default body bytes`);
  });
}

function refusedOn(obs, property) {
  for (const wire of both) {
    const o = obs[wire];
    assert.deepEqual(o.Posts, [], `${wire}: incompatible schema sent a request`);
    assert.deepEqual(o.Attempts, [], `${wire}: a local error must not be an attempt`);
    assert.equal(o.Render, null, `${wire}: returned an incompatible body`);
    for (const [where, e] of [['Render', o.RenderError], ['Respond', o.RespondError]]) {
      assert.ok(e, `${wire}: ${where} did not return a local error`);
      assert.equal(e.Status, null, `${wire}: ${where} returned an HTTP error`);
      assert.ok(e.Detail.includes('submit_review') && e.Detail.includes(property), `${wire}: ${where} error must name submit_review and ${property}`);
    }
  }
}

function loggedOn(obs) {
  for (const wire of both) {
    const {Attempts} = obs[wire];
    assert.equal(Attempts.length, 1, `${wire}: expected the single request to be logged`);
    const r = Attempts[0];
    assert.deepEqual([r.strict_unavailable, r.provider, r.configured_model], [true, route[wire][0], fallbackModel], `${wire}: strict_unavailable route and configured model`);
  }
}

function messagesOn(obs, digest) {
  const [body, raw] = checkedPost(obs.Messages, 'Messages');
  assert.ok(body.tools.every(t => !Object.hasOwn(t, 'strict')), 'Messages: strict key leaked');
  assert.equal(createHash('sha256').update(raw).digest('hex'), digest, 'Messages: body bytes changed');
}

if (require.main !== module) {
  const {Given, When, Then} = require('@cucumber/cucumber');
  const prefix = slug + ': ';
  Given(prefix + 'the submit_review parameters are', function (doc) { this.strictParameters = JSON.parse(doc); });
  When(prefix + 'I send {string} on {string} and {string}', {timeout: 90000}, function (testCase, first, second) {
    this.strictObs = capture(this.strictParameters, testCase, [first, second]);
  });
  When(prefix + 'I send {string} on {string}', {timeout: 90000}, function (testCase, wire) {
    this.strictObs = capture(this.strictParameters, testCase, [wire]);
  });
  Then(prefix + 'submit_review is built by the strict option and its complete schema is sent with strict true on both wires', function () {
    schemaOn(this.strictObs, this.strictParameters, true, true);
  });
  Then(prefix + 'shell and read_file have strict false and the Responses and Chat request SHA-256 digests are {string} and {string}', function (a, b) {
    defaultsOn(this.strictObs, [a, b]);
  });
  Then(prefix + 'both wires refuse submit_review locally naming {string} and make no request', function (property) {
    refusedOn(this.strictObs, property);
  });
  Then(prefix + 'both wires send the same schema with strict false', function () {
    schemaOn(this.strictObs, this.strictParameters, false, false);
  });
  Then(prefix + 'both attempt records carry strict_unavailable for the sending route and configured model', function () {
    loggedOn(this.strictObs);
  });
  Then(prefix + 'the Messages request SHA-256 digest is {string} with no strict key in its tools', function (digest) {
    messagesOn(this.strictObs, digest);
  });
} else {
  const feature = fs.readFileSync(`${dir}/acceptance.feature`, 'utf8');
  const parameters = JSON.parse(feature.match(/^      """json\n([\s\S]+?)^      """$/m)[1]);
  const digests = [...feature.matchAll(/"([a-f0-9]{64})"/g)].map(m => m[1]);
  const cases = ['opt-in', 'defaults', 'optional', 'open nested', 'fallback', 'messages'];
  if (process.argv[2] === '--capture') {
    const result = {};
    for (const c of cases) {
      const o = capture(parameters, c, c === 'messages' ? ['Messages'] : both);
      for (const v of Object.values(o)) {
        v.Attempts = v.Attempts.map(({provider, configured_model, strict_unavailable}) => ({provider, configured_model, strict_unavailable}));
      }
      result[c] = o;
    }
    process.stdout.write(JSON.stringify(result) + '\n');
  } else {
    const mode = process.argv[2];
    assert.ok(['good', 'bad'].includes(mode));
    const o = JSON.parse(fs.readFileSync(`${dir}/observer.json`, 'utf8'));
    const checks = [
      ['opt-in', () => schemaOn(o['opt-in'], parameters, true, true), 'strict true on the wire'],
      ['defaults', () => defaultsOn(o.defaults, digests.slice(0, 2)), 'default strict flags'],
      ['optional', () => refusedOn(o.optional, 'findings'), 'error must name submit_review and findings'],
      ['open nested', () => refusedOn(o['open nested'], 'findings'), 'incompatible schema sent a request'],
      ['fallback', () => schemaOn(o.fallback, parameters, false, false), 'strict false on the wire'],
      ['fallback log', () => loggedOn(o.fallback), 'strict_unavailable route and configured model'],
      ['messages', () => messagesOn(o.messages, digests[2]), 'strict key leaked'],
    ];
    if (mode === 'good') {
      for (const [, check] of checks) check();
      console.log('accepted captured request and refusal evidence for all five outcomes');
    } else {
      const update = (rec, fn) => {
        fn(rec.Render.tools[0]);
        const body = JSON.parse(rec.Posts[0].Body);
        fn(body.tools[0]);
        rec.Posts[0].Body = JSON.stringify(body);
      };
      update(o['opt-in'].Responses, t => { t.strict = false; });
      update(o.defaults['Chat Completions'], t => { t.function.strict = true; });
      o.optional.Responses.RenderError.Detail = 'unnamed error';
      o['open nested'].Responses.Posts = o['opt-in'].Responses.Posts;
      update(o.fallback.Responses, t => { t.strict = true; });
      delete o.fallback.Responses.Attempts[0].strict_unavailable;
      update(o.messages.Messages, t => { t.strict = true; });
      for (const [name, check, diagnostic] of checks) {
        assert.throws(check, e => e.code === 'ERR_ASSERTION' && e.message.includes(diagnostic), name);
      }
      console.log('rejected seven corrupted wire, refusal, and log observations');
      process.exitCode = 23;
    }
  }
}
