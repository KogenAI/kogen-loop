Feature: Shell-yield snapshot group overlaps independent conformance work
  This feature covers conformance/shell_yield_snapshot_test.go: the snapshot group
  must no longer run as a serial barrier, and its real process and snapshot
  guarantees must stay in place.

  Scenario: An independent conformance test resumes before the snapshot group completes
    Given parallelize-shell-yield-snapshot-group: the conformance package runs the snapshot group together with an independent parallel conformance test
    Then parallelize-shell-yield-snapshot-group: the independent conformance test resumes before the snapshot group completes

  Scenario: All nine snapshot subtests keep passing
    Given parallelize-shell-yield-snapshot-group: the conformance package runs the snapshot group together with an independent parallel conformance test
    Then parallelize-shell-yield-snapshot-group: all nine snapshot subtests and their group pass

  Scenario: The snapshot observations are kept and only scheduling changes
    Given parallelize-shell-yield-snapshot-group: the conformance package runs the snapshot group together with an independent parallel conformance test
    Then parallelize-shell-yield-snapshot-group: the snapshot test file keeps every original line and only adds parallel scheduling calls
