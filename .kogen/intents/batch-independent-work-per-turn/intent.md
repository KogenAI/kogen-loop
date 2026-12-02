# Group independent evidence calls per turn

Slug: batch-independent-work-per-turn
Model: not applicable — change the guidance delivered to the model, not the execution or checkpoint state machine.
Acceptance:
- .kogen/intents/batch-independent-work-per-turn/acceptance.feature
- features/steps/batch-independent-work-per-turn__native.js
- features/steps/batch-independent-work-per-turn__driver/native_test.go.txt

Tell the native model to request independent repository searches, file reads and bounded diff inspections in one response, as separate calls with known arguments. Wait for earlier results when they select the next call. Keep writes and effectful shell ordered; do not invite combining effects into a shell script. The guidance must reach the hooked native Build request from Kogen Loop; changing only an unhooked CLI prompt is insufficient. Retain the usual tool names, argument schemas, separate ordered results, limits and failure behavior. Grouping requests does not authorize parallel shell execution, bypass hooks or relax project protections. No new tool, config, provider transport or release route.

## Decisions
- Guide the model through the existing Loop tool description rather than adding a read-only batch operation or changing hooked execution. (decision: D1, round 1) (evidence: tools/defs.go) (source: request)
- A resumed run must neither repeat an uncertain effect nor skip a required checkpoint. (source: request)

## Source comparison
- Addressed request paragraphs 1–3 and acceptance 1–2: the native consumer scenario counts provider requests rather than timing parallel execution. It compares equivalent work with the singleton behavior, checks ordered `function_call_output` items by `call_id` including failure, discovers the dependent path from actual search output, and inspects interrupted custody and safe resume. The local fixture establishes the plumbing, not how a live model will respond. No existing serial effect path is superseded.
- Addressed replay source: Studio Browser UI removal, Build 92f97567, at 16:43 EAT on 2 December in the ongoing first Build round: 535 completed Sol 6.2 Medium calls, 522 exactly one tool call, 65m35s aggregate provider wall, median first byte 1.40s, median full response 6.13s, 36.23M prompt input including 34.25M cache reads. This disk-constrained observation is neither a healthy baseline nor a measure of network latency alone.
- Addressed acceptance 3 as conditional delivery evidence, not an ordinary CI or paid Shape test: use the Studio performance issue and operator's preserved benchmark bundle only under existing Bench authorization. Verify signed Studio 2c06eae09983f65f252daafff17add1cc2d98f2b, exact request revision 1, SHA-256 cf104d87630cc1e1e2ae7f3e4a34ac7c2633071a849ce16d70f3ff3a9a041ce3, approved package and prepared start tree 8a07c1358fa101f9ac8c7eb41d9dbb9721acf9f6 before both arms. Stop on mismatch. Use healthy paired original and changed native assemblies with the same effective model, effort, host, disk headroom and cache policy. Record arm identities, settings and coverage; report provider round trips, input and cache reads separately, per-turn provider/tool wall and checkpoint time where measured, and elapsed time to a candidate passing original acceptance AND fresh independent Review. Report missing measurements and non-passing arms as such. Optional controlled latency must be matched across arms without changing product checks. Record any matched-model, matched-effort Codex result where available; label Claude Code separately as an end-to-end comparison.
- Addressed acceptance 4: reuse current release and rollout. Bind the released Loop revision to the native assembly's resolved dependency and build identity, then read back the installed first consumer's actual identity and evidence that it receives the grouped-call guidance. Record these in delivery evidence before claiming any Studio speedup. Local replacement in the fixture is not adoption. Without authorized Bench results and consumer evidence, report only the deterministic reduction and the outstanding delivery gates. No requested comparison is replaced by a synthetic speedup.

## Tests
- Independent work in fewer requests with unchanged calls and complete ordered results including failed and dependent reads: TestBatchEvidence via nativeExecutor.Start and Round against local fake provider and Git checkout (integration)
- Interrupted mixed response retains the protected refusal, completed prefix and pre-effect checkpoint without uncertain replay: TestBatchInterrupted in native Build (integration)
- Protected shell changes stop and safe resume lands only once: TestNativeShellWriteToTheBaselineStopsTheRound and TestAnInterruptedBuildResumesAndLandsOnceInTheSameConversation in pinned Build (existing)
- Existing timing and overlap semantics stay intact: retain loop turn timing and hooked overlap tests (existing)

## Feasibility
- Use Node, Git, Go from the configured project and go.mod, and the checksum-verified pinned kogen-build module in the driver. Copy that consumer to a temporary directory, resolve Loop to the candidate with go mod edit -replace and run only the four named build tests with a local provider. A dependency/setup failure is not evidence about grouping. Good and bad overlays exercise the same observer on actual Go JSON results with grouping advice present; the bad overlay returns mismatched call IDs.
- evidence: {"id":"native-observer","kind":"observer","inputs":["tools/defs.go","tools/conversation.go"],"observers":["features/steps/batch-independent-work-per-turn__native.js","features/steps/batch-independent-work-per-turn__driver/native_test.go.txt"],"checks":[{"name":"good","command":"node features/steps/batch-independent-work-per-turn__native.js good","exit":0,"output":"grouped evidence accepted\n"},{"name":"bad","command":"node features/steps/batch-independent-work-per-turn__native.js bad","exit":1,"output":"misassociated evidence rejected\n"}]}
