// Local Responses-style script. The timer advances logical work, not wall time.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/KogenAI/kogen-loop/loop"
	"github.com/KogenAI/kogen-loop/provider"
	"github.com/KogenAI/kogen-loop/sys"
	"github.com/KogenAI/kogen-loop/tools"
)

type obj = map[string]any
type script struct {
	mode, root, handle, option string
	value                      any
	waits                      []int
	checkpoints                []any
	n, remaining               int
	advertised                 bool
	cancel                     context.CancelFunc
	interrupted                error
}

func check(ok bool, why string) {
	if !ok {
		panic(why)
	}
}
func file(p string) string {
	b, e := os.ReadFile(p)
	if e != nil {
		panic(e)
	}
	return string(b)
}
func (s *script) after(d time.Duration) <-chan time.Time {
	sec := int(d / time.Second)
	s.waits = append(s.waits, sec)
	fire := make(chan time.Time, 1)
	if len(s.waits) == 1 {
		end := time.Now().Add(4 * time.Second)
		for {
			if _, e := os.Stat(filepath.Join(s.root, "ready")); e == nil {
				break
			}
			check(time.Now().Before(end), "process never ready")
			time.Sleep(time.Millisecond)
		}
	} else {
		switch s.mode {
		case "cancel":
			s.cancel()
			return nil
		case "deadline":
			return nil
		}
		if s.remaining < sec {
			if e := os.WriteFile(filepath.Join(s.root, "release"), nil, 0600); e != nil {
				panic(e)
			}
			return nil
		}
		s.remaining -= sec
	}
	fire <- time.Now()
	return fire
}
func call(id, name string, args obj) obj {
	b, e := json.Marshal(args)
	if e != nil {
		panic(e)
	}
	return obj{"type": "function_call", "call_id": id, "name": name, "arguments": string(b)}
}
func (s *script) Request(_ context.Context, r loop.Request) (*provider.Response, []any, error) {
	s.n++
	check(s.n <= 14, "script exhausted")
	var items []obj
	if s.n == 1 {
		def := r.Tools[0].(obj)
		p := def["parameters"].(obj)
		for k, raw := range p["properties"].(obj) {
			if k == "command" || k == "handle" {
				continue
			}
			prop := raw.(obj)
			switch prop["type"] {
			case "boolean":
				s.option, s.value = k, true
			case "integer":
				s.option, s.value = k, 300
				if max, ok := prop["maximum"]; ok {
					s.value = max
				}
			}
		}
		s.advertised = def["name"] == "shell" && s.option != ""
		for _, k := range p["required"].([]any) {
			if k == s.option {
				s.advertised = false
			}
		}
		prefix := ""
		if s.mode == "bound" || s.mode == "interrupt" {
			prefix = "head -c 100000 /dev/zero | tr '\\000' x; "
		}
		cmd := "echo $$ >> starts; " + prefix + ": > ready; while [ ! -f release ]; do sleep .01; done; printf one; printf two >&2; exit 7"
		items = []obj{call("start", "shell", obj{"command": cmd})}
	} else {
		var results []any
		for _, x := range r.Input {
			m, ok := x.(obj)
			if ok && m["type"] == "function_call_output" {
				results = append(results, m)
			}
		}
		check(reflect.DeepEqual(results, s.checkpoints), "provider transcript differs from checkpoints")
		var env obj
		for i := len(results) - 1; i >= 0; i-- {
			m := results[i].(obj)
			if m["call_id"] == "start" || strings.HasPrefix(m["call_id"].(string), "poll") {
				if e := json.Unmarshal([]byte(m["output"].(string)), &env); e != nil {
					panic(e)
				}
				break
			}
		}
		switch env["status"] {
		case "running":
			args := obj{"handle": env["handle"]}
			if s.mode != "default" && s.n == 2 && s.advertised {
				args[s.option] = s.value
			}
			id := strconv.Itoa(s.n)
			items = []obj{call("poll"+id, "shell", args), call("write"+id, "write_file", obj{"path": "effect" + id, "content": "ok"})}
		case "completed":
			items = []obj{call("end", "finish", obj{})}
		default:
			panic("no shell result")
		}
	}
	return &provider.Response{Items: items}, r.Input, nil
}
func (s *script) checkpoint(_ context.Context, c tools.Call, o tools.Output, terminal bool, input []any) error {
	if terminal {
		return nil
	}
	id := c.CallID().(string)
	if c.Name == "shell" {
		var env obj
		check(len(o.Text) <= 16384 && json.Unmarshal([]byte(o.Text), &env) == nil, "unbounded or invalid shell JSON")
		h, _ := env["handle"].(string)
		if id == "start" {
			s.handle = h
		}
		check(h != "" && h == s.handle, "handle changed")
		large := s.mode == "bound" || s.mode == "interrupt"
		text, ok := env["output"].(string)
		check(ok, "missing output")
		switch env["status"] {
		case "completed":
			check(len(env) == 4 && env["exit_status"] == float64(7), "wrong completed status")
			if large {
				check(strings.HasPrefix(text, "xxx") && strings.Contains(text, "bytes omitted") && strings.HasSuffix(text, "onetwo"), "bad cumulative cut")
			} else {
				check(text == "onetwo", "wrong cumulative output")
			}
		case "running":
			check(len(env) == 3, "wrong running fields")
			if large && id != "start" {
				check(strings.HasPrefix(text, "xxx") && strings.Contains(text, "bytes omitted") && strings.HasSuffix(text, "xxx"), "running output not bounded inside envelope")
			} else if !large {
				check(text == "", "unexpected poll output")
			}
		default:
			panic("unexpected status")
		}
		if id != "start" {
			_, e := os.Stat(filepath.Join(s.root, "effect"+id[4:]))
			check(os.IsNotExist(e), "later write preceded shell checkpoint")
			if s.mode == "interrupt" {
				check(env["status"] == "running", "not live at interrupt")
				return s.interrupted
			}
		}
	} else {
		check(reflect.DeepEqual(input[len(input)-1], s.checkpoints[len(s.checkpoints)-1]), "write did not follow checkpoint")
		if s.mode == "bound" && id == "write2" {
			_, e := os.Stat(filepath.Join(s.root, "effect2"))
			check(os.IsNotExist(e) && o.Text == "refused: effect2 is part of the approved acceptance baseline", "protected write not refused")
		} else {
			check(o.Text == "ok" && file(filepath.Join(s.root, "effect"+id[5:])) == "ok", "missing ordered write")
		}
	}
	s.checkpoints = append(s.checkpoints, c.Output(o))
	return nil
}
func main() {
	root, e := os.MkdirTemp("", "bounded-round-")
	if e != nil {
		panic(e)
	}
	defer os.RemoveAll(root)
	s := script{mode: os.Args[1], root: root, remaining: 241, interrupted: errors.New("checkpoint interrupt")}
	if s.mode == "bound" || s.mode == "interrupt" {
		s.remaining = 301
	}
	limit := 10 * time.Second
	if s.mode == "deadline" {
		limit = 2 * time.Second
	}
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	s.cancel = cancel
	tl := &tools.Tools{Root: root, Session: sys.NewWith(os.Environ(), root), Enabled: []string{"shell", "write_file"}, ShellAfter: s.after}
	if s.mode == "bound" {
		tl.Protected = []string{"effect2"}
	}
	defer tl.EndShellRound()
	res, err := loop.Run(ctx, loop.Round{Tools: tl, Definitions: tools.AsAny(tools.Defs("shell", "write_file"))}, nil, &s, loop.Hooks{AfterCall: s.checkpoint})
	want := map[string]error{"cancel": context.Canceled, "deadline": context.DeadlineExceeded, "interrupt": s.interrupted}[s.mode]
	check(errors.Is(err, want), fmt.Sprintf("round error: %v", err))
	if want == nil {
		check(res.Requests == s.n && res.Ending == loop.EndTerminal, "bad round ending")
	} else {
		_, e := os.Stat(filepath.Join(root, "effect2"))
		check(os.IsNotExist(e), "write survived interruption")
		if s.mode != "interrupt" {
			check(len(s.checkpoints) == 1, "published interrupted retrieval")
		}
	}
	starts := strings.Fields(file(filepath.Join(root, "starts")))
	for _, line := range starts {
		pid, e := strconv.Atoi(line)
		check(e == nil && pid > 1 && errors.Is(syscall.Kill(pid, 0), syscall.ESRCH), "process survived round")
	}
	out, e := tl.Run("shell", obj{"handle": s.handle})
	check(e == nil && out.Text == "error: unknown shell handle", "handle survived round")
	json.NewEncoder(os.Stdout).Encode(obj{"requests": s.n, "starts": len(starts), "waits": s.waits, "advertised": s.advertised})
}
