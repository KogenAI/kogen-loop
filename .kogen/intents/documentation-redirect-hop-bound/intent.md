# Allow five documentation redirects

Slug: documentation-redirect-hop-bound
Model: not applicable — the change is a loop bound in one stateless function
Acceptance:
- .kogen/intents/documentation-redirect-hop-bound/acceptance.feature
- features/steps/documentation-redirect-hop-bound__steps.js
- features/steps/documentation-redirect-hop-bound__driver/driver_test.go.txt

The documentation tool's `get` (tools/documentation.go) says it follows at most five redirects, but its loop allows only five requests in total, so the fifth redirect is not followed. It must follow five redirects (the initial request plus five followed redirects, six requests) and refuse to follow a sixth. A refused sixth redirect ends the walk exactly as an unfollowed redirect does today (status 0, which a fetch reports as `unsupported` with an empty body). The pinned-origin restriction stays in force for every hop. Redirect status handling, origin checks and request headers are out of scope and unchanged. Scope: tools/documentation.go and tools/documentation_test.go.

## Decisions
- A chain with exactly five redirects reaches its final response; a chain requiring six redirects is not followed past the limit, and the sixth redirect is never requested. (constraint: the initial request is not counted as a redirect) (evidence: tools/documentation.go; tools/documentation_test.go) (source: request)
- The limit stays the existing constant docRedirects = 5, with no new setting, flag or environment variable; only the loop's request budget changes to docRedirects + 1. (decision: D2, round 1) (evidence: tools/documentation.go) (source: request)
- A redirect to a different origin remains unfollowed and its target receives no request; origin checks, redirect status codes and request headers are not changed. (decision: D3, round 1) (evidence: tools/documentation.go; tools/documentation_test.go) (source: request)
- Acceptance observes behavior through a Go driver test that the step overlays into package tools at run time (the repository's existing driver convention), so it depends on no test the Build must invent; the Build still adds its own regression tests to tools/documentation_test.go. (decision: D4, round 1) (evidence: features/steps/foreign-kill-busybox-applet__steps.js; tools/documentation_test.go) (assumption: The request is silent on the acceptance mechanism. The repository shows an overlay driver convention, but the Decision carries no assumption marker.) (source: request)
- Five redirects followed, sixth refused; limit stays docRedirects=5 with loop budget docRedirects+1. (decision: D1, round 1) (evidence: tools/documentation.go; tools/documentation_test.go) (assumption: Probes run in a scratch copy showed correct/wrong overlays behave as intended (chain 5 retrieved with 6 requests, chain 6 unsupported with 6 requests, off-origin target gets 0 requests); not Kogen-recorded.) (source: request)

## Source comparison
- Addressed: request acceptance 1 (five redirects reach the final response; counting the initial request as a redirect stops early) — scenario for a chain of 5, control with the old budget.
- Addressed: request acceptance 2 (six redirects not followed past the limit; an unbounded loop would reach the final response) — scenario for a chain of 6 checks status, empty body and exactly six pinned-origin requests; controls for an unbounded loop and a budget of six redirects.
- Addressed: request acceptance 3 (different-origin redirect remains unfollowed) — scenario with a different-origin redirect after two same-origin hops; control drops the origin checks.
- Omitted by request scope: redirect status handling, origin checks and request headers are unchanged.

## Tests
- Five redirects are followed: a tools/documentation_test.go test serving a chain of five same-origin redirects and asserting the final body is retrieved (unit)
- Sixth redirect is refused: a tools/documentation_test.go test serving a chain of six redirects and asserting an unsupported result and that the pinned origin saw six requests (unit)
- Pinned origin stays in force: the existing TestARedirectOffThePinnedOriginIsNotFollowed stays green (existing)
- Chains of five and six redirects and a different-origin redirect through Lookup: the acceptance scenarios with an overlaid driver (scenario)

## Feasibility
- none
