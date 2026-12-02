module bounded_wait {
  var state: str
  var starts: int
  var bound: int
  action init = all { state' = "idle", starts' = 0, bound' = 0 }
  action step = any {
    all { state == "idle", state' = "starting", starts' = starts + 1, bound' = 45 },
    all { state.in(Set("starting", "waiting")), state' = "live", starts' = starts, bound' = 0 },
    all { state == "live", state' = "waiting", starts' = starts, any { bound' = 30, bound' = 300 } },
    all { state.in(Set("starting", "waiting")), state' = "completed", starts' = starts, bound' = 0 },
    all { state' = "closed", starts' = starts, bound' = 0 }
  }
  val custody = starts <= 1 and (state.in(Set("live", "waiting", "completed")) implies starts == 1)
  val bounded = if (state == "waiting") bound.in(Set(30, 300)) else if (state == "starting") bound == 45 else bound == 0
}
