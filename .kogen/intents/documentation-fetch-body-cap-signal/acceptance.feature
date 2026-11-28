Feature: Documentation fetch reports whether the body is complete, capped or unknown
  This feature checks that a documentation fetch states, from evidence read within the 8388608-byte cap, whether the retrieved body is the whole response, was cut at the cap, or cannot be told, and that body, output limit, ranges and search stay as they were.

  Background:
    Given documentation-fetch-body-cap-signal: the documentation tool is available

  Scenario: A response of exactly 8 MiB keeps its body size and the output limit
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a response with Content-Length 8388608 that is sent in full
    Then documentation-fetch-body-cap-signal: the fetch is retrieved
    And documentation-fetch-body-cap-signal: body_total is 8388608
    And documentation-fetch-body-cap-signal: the delivered result is truncated and at most 16384 bytes

  Scenario: A validly framed response of exactly 8 MiB is complete
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a response with Content-Length 8388608 that is sent in full
    Then documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "complete"

  Scenario: A response framed as larger than 8 MiB is read only up to the cap and the output limit holds
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a response with Content-Length 8388609 whose server sends 8388608 bytes and then waits
    Then documentation-fetch-body-cap-signal: the fetch is retrieved
    And documentation-fetch-body-cap-signal: body_total is 8388608
    And documentation-fetch-body-cap-signal: the delivered result is truncated and at most 16384 bytes

  Scenario: A response framed as larger than 8 MiB is capped without reading beyond the cap
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a response with Content-Length 8388609 whose server sends 8388608 bytes and then waits
    Then documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "capped"

  Scenario: An unframed full buffer keeps its body size and the output limit
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a chunked response whose server sends 8388608 bytes and then waits
    Then documentation-fetch-body-cap-signal: the fetch is retrieved
    And documentation-fetch-body-cap-signal: body_total is 8388608
    And documentation-fetch-body-cap-signal: the delivered result is truncated and at most 16384 bytes

  Scenario: A full buffer without EOF or decisive framing is unknown
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a chunked response whose server sends 8388608 bytes and then waits
    Then documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "unknown"

  Scenario: A smaller response that ends at EOF is complete even without Content-Length
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a chunked response of 5000 bytes that ends normally
    Then documentation-fetch-body-cap-signal: body_total is 5000
    And documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "complete"

  Scenario: A small complete fetch keeps its body and metadata
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a small response without a range
    Then documentation-fetch-body-cap-signal: the result apart from any added field is exactly
      """
      {"operation":"fetch","status":"retrieved","query":"","url":"BASE/page","sources":[],"body":"small body\n","untrusted":true,"truncated":false,"error":"","body_total":11}
      """
    And documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "complete"

  Scenario: A ranged small fetch keeps its offsets
    When documentation-fetch-body-cap-signal: a pinned-origin fetch reads a small response with offset 6
    Then documentation-fetch-body-cap-signal: the result apart from any added field is exactly
      """
      {"operation":"fetch","status":"retrieved","query":"","url":"BASE/page","sources":[],"body":"body\n","untrusted":true,"truncated":false,"error":"","body_total":11,"body_offset":6}
      """
    And documentation-fetch-body-cap-signal: the fetch is retrieved and its added completeness field is "complete"

  Scenario: Search results are unchanged
    When documentation-fetch-body-cap-signal: a pinned-origin search is made
    Then documentation-fetch-body-cap-signal: the result is exactly
      """
      {"operation":"search","status":"retrieved","query":"q","url":"","sources":[{"url":"BASE/a","title":"A"}],"body":"","untrusted":false,"truncated":false,"error":""}
      """
