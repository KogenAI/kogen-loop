Feature: Record native ChatGPT authentication in existing evidence
  This feature reproduces the sign-in ambiguity reported by EU native Review and
  the 4 December 2026 runner incident with synthetic credentials and loopback endpoints.

  Scenario: Successful runs unchanged
    A fresh saved sign-in completes Review without refreshing.
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "fresh"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":0,"bearers":["saved"],"saved":"unchanged","completed":true,"attempts":[{"route":"chatgpt_oauth","refresh_outcome":"not_attempted"}]}
      """

  Scenario: An expiring sign-in refreshes and completes the same Review
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "accepted"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":1,"bearers":["rotated"],"saved":"rotated","completed":true,"attempts":[{"route":"chatgpt_oauth","refresh_outcome":"accepted"}]}
      """

  Scenario: Refresh outcome is recorded
    A received proactive OAuth refusal is visible without an inference attempt.
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "invalid_grant"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":1,"bearers":[],"saved":"unchanged","completed":false,"attempts":[],"failure":{"route":"chatgpt_oauth","refresh_outcome":"refused","failure_class":"invalid_grant","http_status":400,"reauthorization_required":true},"reason":"login","login_hint":true}
      """

  Scenario: A refused refresh after 401 retains the token cause and the inference status
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "reused"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":1,"bearers":["saved"],"saved":"unchanged","completed":false,"attempts":[{"route":"chatgpt_oauth","refresh_outcome":"refused","failure_class":"refresh_token_reused","http_status":401,"reauthorization_required":true}],"failure":{"route":"chatgpt_oauth","refresh_outcome":"refused","failure_class":"refresh_token_reused","http_status":401,"reauthorization_required":true},"reason":"login","login_hint":true,"inference_status":401}
      """

  Scenario: No secrets in the record
    An unknown token error after 401 does not suggest reauthorization.
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "unknown"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":1,"bearers":["saved"],"saved":"unchanged","completed":false,"attempts":[{"route":"chatgpt_oauth","refresh_outcome":"refused","failure_class":"http_error","http_status":503}],"failure":{"route":"chatgpt_oauth","refresh_outcome":"refused","failure_class":"http_error","http_status":503},"reason":"login","login_hint":false,"inference_status":401}
      """

  Scenario: A lock wait that spends the budget is not a provider refusal
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "blocked"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":0,"bearers":[],"saved":"unchanged","completed":false,"attempts":[],"failure":{"route":"chatgpt_oauth","refresh_outcome":"not_attempted","failure_class":"local_stop"},"reason":"unavailable","login_hint":false}
      """

  Scenario: Recovery after 401 uses the rotated credential and retains both attempts
    When loop-record-chatgpt-refresh-outcome: I run native Review authentication with "recovered"
    Then loop-record-chatgpt-refresh-outcome: the retained authentication evidence matches
      """
      {"token_posts":1,"bearers":["saved","rotated"],"saved":"rotated","completed":true,"attempts":[{"route":"chatgpt_oauth","refresh_outcome":"accepted"},{"route":"chatgpt_oauth","refresh_outcome":"accepted"}]}
      """
