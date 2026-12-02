Feature: Bound an explicitly longer retrieval on the existing shell tool
  Studio Browser UI retirement, native Build 92f97567: eight empty polls on one mix test handle cost 34.955 seconds of model-response wall time beyond shell waiting. Independent read batching at 7eadbbf7 is not the comparison. The script uses a real shell but advances 241 seconds of remaining work with ShellAfter. Count the initial request, every retrieval and the final model request, not elapsed Studio time.

  Scenario: Eight empty polls become one completing retrieval
    The same script in two fresh rounds yields one command, withholds output until release, then gets completed JSON for its handle with exit_status 7 and cumulative output onetwo. Each retrieval precedes an effect in its batch. Checkpoint before the write; replay both outputs in order on the next request. Discover the opt-in from the shell definition sent to the model.
    Then loop-bounded-shell-handle-wait: the hooked transcripts match:
      | mode    | requests | starts | waits                         | advertised |
      | default | 11       | 1      | 45,30,30,30,30,30,30,30,30,30 | -          |
      | long    | 3        | 1      | 45,extended                   | yes        |

  Scenario: The ceiling returns a live bounded result and does not stick
    With 301 seconds of remaining work and a large output, a long wait elapses. The running envelope retains the same handle and bounded cumulative output (at most 16384 serialized bytes, cut inside output). The next effect in that batch is a protected write: verify refusal and no created file. Omit the option on the next retrieval; the same process completes without firing that timer.
    Then loop-bounded-shell-handle-wait: the hooked transcripts match:
      | mode  | requests | starts | waits          | advertised |
      | bound | 4        | 1      | 45,extended,30 | yes        |

  Scenario: Caller interruption wins and custody ends at round return
    Cancel during the longer retrieval or let the caller deadline expire with its timer unfired. Expect context.Canceled or context.DeadlineExceeded respectively; no interrupted result or later effect. Separately interrupt from the running-result checkpoint at the long bound. All three rounds stop before the next request, leave no live actor and reject the expired handle.
    Then loop-bounded-shell-handle-wait: the hooked transcripts match:
      | mode      | requests | starts | waits       | advertised |
      | cancel    | 2        | 1      | 45,extended | yes        |
      | deadline  | 2        | 1      | 45,extended | yes        |
      | interrupt | 2        | 1      | 45,extended | yes        |
