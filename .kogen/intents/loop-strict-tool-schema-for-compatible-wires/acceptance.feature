Feature: Send strict schemas for opted-in native tools
  This feature is limited to kogen-loop and ordinary delivery. Issue 35845063:
  Terra medium returned submit_review without findings (outputs 91 to 423 tokens,
  reasoning 0 to 31). On a route that honors strict mode the requested schema
  makes findings mandatory. This fixture observes requests, not model compliance.
  kogen-review opt-in, silent non-enforcement detection, received argument validation,
  live ChatGPT subscription and QwenCloud qualification, and parallel tool-call
  controls are outside this change.

  Background:
    Given loop-strict-tool-schema-for-compatible-wires: the submit_review parameters are
      """json
      {
        "type": "object",
        "properties": {
          "verdict": {"type":"string","enum":["approve","changes"]},
          "findings": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {"type":"string"},
                "line": {"type":"integer"},
                "severity": {"type":"string","enum":["blocking","note"]},
                "message": {"type":"string"}
              },
              "required": ["path","line","severity","message"],
              "additionalProperties": false
            }
          }
        },
        "required": ["verdict","findings"],
        "additionalProperties": false
      }
      """

  Scenario: Opt-in strict definition
    When loop-strict-tool-schema-for-compatible-wires: I send "opt-in" on "Responses" and "Chat Completions"
    Then loop-strict-tool-schema-for-compatible-wires: submit_review is built by the strict option and its complete schema is sent with strict true on both wires

  Scenario: Default unchanged
    When loop-strict-tool-schema-for-compatible-wires: I send "defaults" on "Responses" and "Chat Completions"
    Then loop-strict-tool-schema-for-compatible-wires: shell and read_file have strict false and the Responses and Chat request SHA-256 digests are "b6d60b1ebb136ff2aa3bbc44752661740740b75f6f78b0fd29b6183e1ba80314" and "8ca86eaf4ba8b5203725eaf04199ad9ae2fb9329640327083e6801b225c4b79d"

  Scenario: Incompatible schema refused before sending
    When loop-strict-tool-schema-for-compatible-wires: I send "optional" on "Responses" and "Chat Completions"
    Then loop-strict-tool-schema-for-compatible-wires: both wires refuse submit_review locally naming "findings" and make no request

  Scenario: An open object inside array items is refused locally
    When loop-strict-tool-schema-for-compatible-wires: I send "open nested" on "Responses" and "Chat Completions"
    Then loop-strict-tool-schema-for-compatible-wires: both wires refuse submit_review locally naming "findings" and make no request

  Scenario: Unsupported routes fall back
    When loop-strict-tool-schema-for-compatible-wires: I send "fallback" on "Responses" and "Chat Completions"
    Then loop-strict-tool-schema-for-compatible-wires: both wires send the same schema with strict false
    And loop-strict-tool-schema-for-compatible-wires: both attempt records carry strict_unavailable for the sending route and configured model

  Scenario: Claude path unaffected
    When loop-strict-tool-schema-for-compatible-wires: I send "messages" on "Messages"
    Then loop-strict-tool-schema-for-compatible-wires: the Messages request SHA-256 digest is "a8feafd35d1918d44484706f4ff49994d17aafb61e188c015fece2222ddd7960" with no strict key in its tools
