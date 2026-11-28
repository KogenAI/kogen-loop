Feature: Documentation fetch follows five redirects and no more
  This feature checks that a pinned-origin documentation fetch follows exactly five redirects, refuses a sixth, and never follows a redirect to a different origin.

  Background:
    Given documentation-redirect-hop-bound: the documentation tool is available

  Scenario: A chain of exactly five redirects reaches its final response
    When documentation-redirect-hop-bound: a pinned-origin fetch walks a chain of 5 same-origin redirects
    Then documentation-redirect-hop-bound: the fetch reaches the final response "FINAL"
    And documentation-redirect-hop-bound: the pinned origin received exactly 6 requests

  Scenario: A chain requiring six redirects is not followed past the limit
    When documentation-redirect-hop-bound: a pinned-origin fetch walks a chain of 6 same-origin redirects
    Then documentation-redirect-hop-bound: the fetch is unsupported with an empty body
    And documentation-redirect-hop-bound: the pinned origin received exactly 6 requests

  Scenario: A redirect to a different origin is not followed
    When documentation-redirect-hop-bound: a pinned-origin fetch walks a chain of 2 same-origin redirects whose last hop redirects to a different origin
    Then documentation-redirect-hop-bound: the different origin received no request
    And documentation-redirect-hop-bound: the fetch is unsupported with an empty body
    And documentation-redirect-hop-bound: the pinned origin received exactly 3 requests
