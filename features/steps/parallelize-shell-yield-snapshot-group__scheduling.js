'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const {Given, Then} = require('@cucumber/cucumber');

const root = path.resolve(__dirname, '..', '..');
const source = 'conformance/shell_yield_snapshot_test.go';
const group = 'TestShellLifecycleYieldSnapshot';
const independent = 'TestSessionToolResultCarriesElapsedMS';
const subtests = ['discarded'];
for (const session of ['explicit', 'implicit']) for (const ending of ['no_call', 'terminal', 'requester', 'hook']) subtests.push(session + '/' + ending);

// The non-blank, non-comment lines of the snapshot test file at e15b9a4, trimmed.
const original = [
  "package conformance",
  "import (",
  "\"context\"",
  "\"encoding/json\"",
  "\"errors\"",
  "\"os\"",
  "\"os/exec\"",
  "\"path/filepath\"",
  "\"sync/atomic\"",
  "\"syscall\"",
  "\"testing\"",
  "\"time\"",
  "\"github.com/KogenAI/kogen-loop/internal/delivery\"",
  "\"github.com/KogenAI/kogen-loop/loop\"",
  "\"github.com/KogenAI/kogen-loop/provider\"",
  "\"github.com/KogenAI/kogen-loop/tools\"",
  ")",
  "type snapshotRequester struct {",
  "scripted",
  "t       *testing.T",
  "root    string",
  "process owned",
  "groups  []int",
  "failure error",
  "}",
  "func (s *snapshotRequester) Request(ctx context.Context, r loop.Request) (*provider.Response, []any, error) {",
  "if len(s.asked) == 1 {",
  "text := shellResult(s.t, r, \"c1\")",
  "var result struct {",
  "Status string `json:\"status\"`",
  "Handle string `json:\"handle\"`",
  "}",
  "if err := json.Unmarshal([]byte(text), &result); err != nil || result.Status != \"running\" || result.Handle == \"\" {",
  "s.t.Fatalf(\"yield: %q: %v\", text, err)",
  "}",
  "pidPath := filepath.Join(s.root, \"writer.pid\")",
  "for deadline := time.Now().Add(10 * time.Second); pidIfWritten(pidPath) == 0; time.Sleep(10 * time.Millisecond) {",
  "if time.Now().After(deadline) {",
  "s.t.Fatal(\"writer failed to start\")",
  "}",
  "}",
  "s.process = own(s.t, pidPath)",
  "pgid, err := syscall.Getpgid(s.process.pid)",
  "if err != nil {",
  "s.t.Fatal(err)",
  "}",
  "s.groups = []int{pgid}",
  "s.t.Cleanup(func() {",
  "if s.process.live(s.t) {",
  "syscall.Kill(-pgid, syscall.SIGKILL)",
  "}",
  "})",
  "if !s.process.live(s.t) {",
  "s.t.Fatal(\"writer did not survive yield\")",
  "}",
  "if data, err := os.ReadFile(filepath.Join(s.root, \"writes\")); err != nil || len(data) == 0 {",
  "s.t.Fatalf(\"writer did not produce files: %q %v\", data, err)",
  "}",
  "if s.failure != nil {",
  "return nil, nil, s.failure",
  "}",
  "}",
  "return s.scripted.Request(ctx, r)",
  "}",
  "func TestShellLifecycleYieldSnapshot(t *testing.T) {",
  "t.Run(\"discarded\", testSnapshotDiscarded)",
  "for _, session := range []string{\"explicit\", \"implicit\"} {",
  "for _, ending := range []string{\"no_call\", \"terminal\", \"requester\", \"hook\"} {",
  "t.Run(session+\"/\"+ending, func(t *testing.T) {",
  "t.Parallel()",
  "l := newLifecycleRun(t)",
  "var waits atomic.Int32",
  "l.rd.Tools.ShellAfter = func(wait time.Duration) <-chan time.Time {",
  "if waits.Add(1) > 1 {",
  "return nil",
  "}",
  "if wait != 45*time.Second {",
  "t.Errorf(\"the first shell wait is %v, want 45s\", wait)",
  "}",
  "fire := make(chan time.Time, 1)",
  "go func() {",
  "pidPath, writes := filepath.Join(l.w.root, \"writer.pid\"), filepath.Join(l.w.root, \"writes\")",
  "for end := time.Now().Add(10 * time.Second); time.Now().Before(end); time.Sleep(10 * time.Millisecond) {",
  "if data, err := os.ReadFile(writes); pidIfWritten(pidPath) != 0 && err == nil && len(data) > 0 {",
  "break",
  "}",
  "}",
  "fire <- time.Now()",
  "}()",
  "return fire",
  "}",
  "if session == \"implicit\" {",
  "l.rd.Tools.Session = nil",
  "}",
  "init := exec.Command(\"git\", \"init\", \"-q\", l.w.root)",
  "if out, err := init.CombinedOutput(); err != nil {",
  "t.Fatalf(\"git init: %s %v\", out, err)",
  "}",
  "dir := filepath.Join(l.w.root, \"internal/tmpl\")",
  "if err := os.MkdirAll(dir, 0755); err != nil {",
  "t.Fatal(err)",
  "}",
  "transient := filepath.Join(dir, \"expand_test.go.2127067331120939396\")",
  "command := `echo $$ > writer.pid; trap 'rm -f internal/tmpl/expand_test.go.2127067331120939396; exit' TERM INT; while :; do : > internal/tmpl/expand_test.go.2127067331120939396; echo x >> writes; sleep .01; rm -f internal/tmpl/expand_test.go.2127067331120939396; done`",
  "last := message(\"done\")",
  "if ending == \"terminal\" {",
  "last = fakeCall(\"finish\", \"finish\", `{\"summary\":\"s\"}`)",
  "}",
  "sentinel := errors.New(\"snapshot sentinel\")",
  "rq := &snapshotRequester{t: t, root: l.w.root, scripted: scripted{responses: []*provider.Response{respond(\"r1\", shellItem(\"c1\", command)), respond(\"r2\", last)}}}",
  "if ending == \"requester\" {",
  "rq.failure = sentinel",
  "}",
  "var hooks loop.Hooks",
  "if ending == \"hook\" {",
  "hooks.AfterCall = func(_ context.Context, c tools.Call, out tools.Output, _ bool, _ []any) error {",
  "if c.CallID() == \"c2\" {",
  "return sentinel",
  "}",
  "return nil",
  "}",
  "rq.responses[1] = respond(\"r2\", shellItem(\"c2\", \"true\"))",
  "}",
  "res, err := loop.Run(context.Background(), l.rd, []any{userMessage(\"go\")}, rq, hooks)",
  "if ending == \"hook\" || ending == \"requester\" {",
  "if err != sentinel {",
  "t.Fatalf(\"error %v\", err)",
  "}",
  "} else if err != nil || (ending == \"no_call\") != (res.Ending == loop.EndNoCall) {",
  "t.Fatalf(\"result %+v: %v\", res, err)",
  "}",
  "if rq.process.live(t) {",
  "t.Error(\"writer alive at return\")",
  "}",
  "for _, g := range rq.groups {",
  "if members := liveMembers(t, g); len(members) != 0 {",
  "t.Errorf(\"group alive at return: %v\", members)",
  "}",
  "}",
  "if _, err := os.Stat(transient); !errors.Is(err, os.ErrNotExist) {",
  "t.Errorf(\"transient at return: %v\", err)",
  "}",
  "cmd := exec.Command(\"git\", \"add\", \"-A\", \"--\", \".\")",
  "cmd.Dir = l.w.root",
  "if out, err := cmd.CombinedOutput(); err != nil {",
  "t.Errorf(\"git add: %s %v\", out, err)",
  "}",
  "before, err := os.ReadFile(filepath.Join(l.w.root, \"writes\"))",
  "if err != nil {",
  "t.Fatal(err)",
  "}",
  "deadline := time.Now().Add(2 * time.Second)",
  "for time.Now().Before(deadline) {",
  "if _, err := os.Stat(transient); !errors.Is(err, os.ErrNotExist) {",
  "t.Fatalf(\"transient reappeared: %v\", err)",
  "}",
  "after, err := os.ReadFile(filepath.Join(l.w.root, \"writes\"))",
  "if err != nil || string(after) != string(before) {",
  "t.Fatalf(\"writes advanced: %v\", err)",
  "}",
  "time.Sleep(10 * time.Millisecond)",
  "}",
  "})",
  "}",
  "}",
  "}",
  "type snapshotRetry struct {",
  "t    *testing.T",
  "root string",
  "}",
  "func (s *snapshotRetry) Request(ctx context.Context, r loop.Request) (*provider.Response, []any, error) {",
  "sink := delivery.From(ctx)",
  "command := `echo $$ > leader.pid; (while :; do echo x >> retry-writes; sleep .05; done) >/dev/null 2>&1 & echo $! > child.pid; sleep 2`",
  "sink.Done(0, shellItem(\"discarded\", command))",
  "leaderPath := filepath.Join(s.root, \"leader.pid\")",
  "childPath := filepath.Join(s.root, \"child.pid\")",
  "for deadline := time.Now().Add(10 * time.Second); pidIfWritten(leaderPath) == 0 || pidIfWritten(childPath) == 0; time.Sleep(10 * time.Millisecond) {",
  "if time.Now().After(deadline) {",
  "s.t.Fatal(\"retry fixture failed to start\")",
  "}",
  "}",
  "child := own(s.t, childPath)",
  "leader := own(s.t, leaderPath)",
  "pgid, err := syscall.Getpgid(child.pid)",
  "if err != nil {",
  "s.t.Fatal(err)",
  "}",
  "s.t.Cleanup(func() {",
  "if child.live(s.t) {",
  "syscall.Kill(-pgid, syscall.SIGKILL)",
  "}",
  "})",
  "for deadline := time.Now().Add(10 * time.Second); leader.live(s.t); time.Sleep(10 * time.Millisecond) {",
  "if time.Now().After(deadline) {",
  "s.t.Fatal(\"leader failed to finish\")",
  "}",
  "}",
  "if !child.live(s.t) {",
  "s.t.Fatal(\"retry child died before abort\")",
  "}",
  "sink.Abort()",
  "if child.live(s.t) {",
  "s.t.Error(\"discarded attempt left child alive before retry\")",
  "}",
  "return respond(\"retry\", message(\"done\")), r.Input, nil",
  "}",
  "func testSnapshotDiscarded(t *testing.T) {",
  "l := newLifecycleRun(t)",
  "rq := &snapshotRetry{t: t, root: l.w.root}",
  "res, err := loop.Run(context.Background(), l.rd, []any{userMessage(\"go\")}, rq, loop.Hooks{})",
  "if err != nil || res.Ending != loop.EndNoCall {",
  "t.Fatalf(\"retry: %+v %v\", res, err)",
  "}",
  "}"
];

let memo;
function run() {
  if (memo) return memo;
  const args = ['test', './conformance', '-run', '^(' + group + '|' + independent + ')$', '-json', '-count=1', '-timeout=100s'];
  const r = spawnSync('go', args, {cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 110000});
  const events = [];
  for (const line of r.stdout.split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch (e) { assert.fail('go ' + args.join(' ') + ' printed non-JSON: ' + line); }
  }
  memo = {events, status: r.status, text: 'go ' + args.join(' ') + ' exit ' + r.status + ': ' + (r.stderr || '').slice(-2000)};
  return memo;
}
const last = (events, test, action) => {
  let at = -1;
  events.forEach((e, i) => { if (e.Test === test && e.Action === action) at = i; });
  return at;
};

Given('parallelize-shell-yield-snapshot-group: the conformance package runs the snapshot group together with an independent parallel conformance test', function () {
  const r = run();
  assert.equal(r.status, 0, r.text);
});

Then('parallelize-shell-yield-snapshot-group: the independent conformance test resumes before the snapshot group completes', function () {
  const {events, text} = run();
  const resumed = last(events, independent, 'cont');
  const done = last(events, group, 'pass');
  assert.ok(done >= 0, group + ' did not pass: ' + text);
  assert.ok(resumed >= 0, independent + ' never resumed from a pause: ' + text);
  assert.ok(resumed < done, independent + ' resumed (event ' + resumed + ') only after ' + group + ' completed (event ' + done + ')');
});

Then('parallelize-shell-yield-snapshot-group: all nine snapshot subtests and their group pass', function () {
  const {events, text} = run();
  assert.equal(subtests.length, 9);
  for (const name of subtests) {
    const test = group + '/' + name;
    const outcomes = events.filter(e => e.Test === test && ['pass', 'fail', 'skip'].includes(e.Action)).map(e => e.Action);
    assert.deepEqual(outcomes, ['pass'], test + ' outcomes: ' + JSON.stringify(outcomes) + '; ' + text);
  }
  const seen = new Set(events.filter(e => e.Test && e.Test.startsWith(group + '/') && e.Action === 'pass').map(e => e.Test));
  assert.deepEqual([...seen].sort(), subtests.map(n => group + '/' + n).sort(), 'subtests that passed');
  assert.ok(last(events, group, 'pass') >= 0, group + ' did not pass: ' + text);
});

function counts(lines) {
  const m = new Map();
  for (const l of lines) m.set(l, (m.get(l) || 0) + 1);
  return m;
}

Then('parallelize-shell-yield-snapshot-group: the snapshot test file keeps every original line and only adds parallel scheduling calls', function () {
  const lines = fs.readFileSync(path.join(root, source), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('//'));
  const want = counts(original), got = counts(lines);
  for (const [line, n] of want) assert.ok((got.get(line) || 0) >= n, source + ' lost or weakened original line: ' + line);
  const extra = [];
  for (const [line, n] of got) for (let i = want.get(line) || 0; i < n; i++) extra.push(line);
  assert.deepEqual([...new Set(extra)], ['t.Parallel()'], source + ' added lines other than t.Parallel(): ' + JSON.stringify(extra));
  const at = lines.indexOf('func ' + group + '(t *testing.T) {');
  assert.ok(at >= 0, group + ' declaration is missing');
  assert.equal(lines[at + 1], 't.Parallel()', group + ' must call t.Parallel() first so it overlaps other top-level tests');
});
