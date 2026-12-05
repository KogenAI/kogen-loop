Feature: Check a role's saved login without a model request
  This feature observes the exported CheckLogin method through go test output, using the provider's existing temporary HOME, clock and loopback fixtures for KOGEN_AUTH_URL and KOGEN_PROVIDER_URL.

  Scenario: Fresh sign-in needs no request
    Given loop-chatgpt-check-login-without-model: the "Fresh" loopback fixture has a saved ChatGPT login expiring in more than 60 seconds
    Then loop-chatgpt-check-login-without-model: go test reports the expected CheckLogin outcome
      """
      {"error":"","exit":0,"auth_requests":0,"refresh_requests":0,"model_requests":0}
      """

  Scenario: Near-expiry sign-in refreshed once
    Given loop-chatgpt-check-login-without-model: the "Near" loopback fixture has a saved ChatGPT login expiring within 60 seconds and a successful refresh reply
    Then loop-chatgpt-check-login-without-model: go test reports the expected CheckLogin outcome
      """
      {"error":"","exit":0,"auth_requests":1,"refresh_requests":1,"model_requests":0,"saved_access":"rotated-access"}
      """

  Scenario: Rejected refresh reported
    Given loop-chatgpt-check-login-without-model: the "Rejected" loopback fixture has a saved ChatGPT login due for refresh and an invalid_grant reply
    Then loop-chatgpt-check-login-without-model: go test reports the expected CheckLogin outcome
      """
      {"error":"provider/login: the ChatGPT sign-in was rejected; run kogen provider login chatgpt","exit":4,"auth_requests":1,"refresh_requests":1,"model_requests":0}
      """

  Scenario: Missing sign-in reported
    Given loop-chatgpt-check-login-without-model: the "Missing" loopback fixture has no saved ChatGPT login
    Then loop-chatgpt-check-login-without-model: go test reports the expected CheckLogin outcome
      """
      {"error":"provider/login: not signed in; run kogen provider login chatgpt","exit":4,"offline_error":"provider/login: not signed in; run kogen provider login chatgpt","offline_exit":4,"auth_requests":0,"refresh_requests":0,"model_requests":0}
      """

  Scenario: Role preflight applies before and during the credential check
    Given loop-chatgpt-check-login-without-model: the "Preflight" loopback fixture checks unknown providers, invalid seams, missing base URLs, invalid budgets, and a lowered budget spent during refresh
    Then loop-chatgpt-check-login-without-model: go test reports the expected CheckLogin outcome
      """
      {
        "UnknownProvider":{"error":"provider/refused: unknown provider nobody","exit":4,"auth_requests":0,"refresh_requests":0,"model_requests":0},
        "InvalidSeam":{"error":"environment/invalid_test_seam: KOGEN_PROVIDER_URL must be http://127.0.0.1:<port> or http://localhost:<port>","exit":3,"auth_requests":0,"refresh_requests":0,"model_requests":0},
        "MissingBaseURL":{"error":"provider/refused: openai-compatible needs base_url in .kogen/project.yaml","exit":4,"auth_requests":0,"refresh_requests":0,"model_requests":0},
        "InvalidBudget":{"error":"provider/refused: response budget must be zero or between 1s and 30m0s","exit":4,"auth_requests":0,"refresh_requests":0,"model_requests":0},
        "SpentBudget":{"error":"provider/unavailable: ChatGPT response wait exceeded 5s","exit":4,"auth_requests":1,"refresh_requests":1,"model_requests":0}
      }
      """
