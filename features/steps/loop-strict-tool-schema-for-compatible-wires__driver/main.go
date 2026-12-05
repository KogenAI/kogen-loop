package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"github.com/KogenAI/kogen-loop/provider"
	"github.com/KogenAI/kogen-loop/sys"
	"github.com/KogenAI/kogen-loop/tools"
)

type input struct {
	Wire, Case string
	Parameters map[string]any
}

type request struct{ Method, Path, Body string }
type fault struct {
	Class, Reason, Detail string
	Exit                  int
	Status                any
}
type observation struct {
	Builder, Unchanged bool
	Posts              []request
	Attempts           []map[string]any
	Render             map[string]any
	RenderError        *fault
	RespondError       *fault
}

type log struct{ records []map[string]any }

func (l *log) Attempt(m map[string]any) { l.records = append(l.records, m) }

func describe(err error) *fault {
	if err == nil {
		return nil
	}
	var e *sys.Error
	if !errors.As(err, &e) {
		return &fault{Detail: err.Error()}
	}
	return &fault{Class: e.Class, Reason: e.Reason, Detail: e.Detail, Exit: e.Exit, Status: e.ProviderFailure["http_status"]}
}

// Runtime assertion keeps this fixture runnable before the additive method exists.
// The raw fallback is for baseline observation only; it cannot satisfy the opt-in scenario.
type builder interface {
	FunctionDefinition(string, string, map[string]any, bool) map[string]any
}

func observe(in input) (observation, error) {
	var out observation
	home, err := os.MkdirTemp("", "strict-tools-home-")
	if err != nil {
		return out, err
	}
	defer os.RemoveAll(home)
	var mu sync.Mutex
	posts := []request{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, "capture failed", http.StatusInternalServerError)
			return
		}
		mu.Lock()
		posts = append(posts, request{r.Method, r.URL.Path, string(b)})
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		io.WriteString(w, `{"error":{"type":"invalid_request_error","code":"invalid_request_error","message":"synthetic wire capture"}}`)
	}))
	defer srv.Close()

	role := provider.Role{Model: "fixture", Effort: "medium"}
	env := []string{"HOME=" + home}
	var creds string
	switch in.Wire {
	case "Responses":
		role.Provider = "chatgpt"
		env = append(env, "KOGEN_PROVIDER_URL="+srv.URL, "KOGEN_AUTH_URL="+srv.URL)
		creds = fmt.Sprintf(`{"client_id":"oaiapp_fixture","access_token":"fake-access","refresh_token":"fake-refresh","expires_at":%d}`, time.Now().Add(time.Hour).Unix())
	case "Chat Completions":
		role.Provider, role.BaseURL = "openai-compatible", srv.URL+"/v1"
	case "Messages":
		role.Provider, role.Model = "anthropic", "claude-sonnet-5-5"
		env = append(env, "KOGEN_PROVIDER_URL="+srv.URL)
		creds = `{"provider":"anthropic","api_key":"SYNTHETIC_API_KEY_0001"}`
	default:
		return out, fmt.Errorf("unknown wire %q", in.Wire)
	}
	if in.Case == "fallback" {
		role.Model = "fixture-strict-unsupported"
	}
	if creds != "" {
		dir := filepath.Join(home, ".kogen", "credentials")
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return out, err
		}
		if err := os.WriteFile(filepath.Join(dir, role.Provider+".json"), []byte(creds), 0o600); err != nil {
			return out, err
		}
	}
	defs := tools.Defs(tools.ShellTool, tools.ReadFileTool)
	const name, desc = "submit_review", "Submit the review: verdict approve or changes, with findings."
	if in.Case != "defaults" {
		d := map[string]any{"type": "function", "name": name, "description": desc, "parameters": in.Parameters, "strict": true}
		if b, ok := any(&tools.Tools{}).(builder); in.Case == "opt-in" && ok {
			out.Builder = true
			d = b.FunctionDefinition(name, desc, in.Parameters, true)
		}
		if in.Case == "messages" {
			defs = append(defs, d)
		} else {
			defs = []map[string]any{d}
		}
	}
	req := provider.Request{
		Role: role, Tools: tools.AsAny(defs), Instructions: "policy", CacheID: "fixed-cache-id", Single: true,
		Input: []any{map[string]any{"role": "user", "content": []any{map[string]any{"type": "input_text", "text": "hi"}}}},
	}
	before, err := json.Marshal(req.Tools)
	if err != nil {
		return out, err
	}
	c := provider.NewClient("")
	body, renderErr := c.Render(req)
	l := log{records: []map[string]any{}}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, sendErr := c.Respond(ctx, sys.NewWith(env, home), req, &l)
	after, err := json.Marshal(req.Tools)
	if err != nil {
		return out, err
	}
	mu.Lock()
	defer mu.Unlock()
	out.Posts, out.Attempts = slices.Clone(posts), l.records
	out.Render, out.RenderError, out.RespondError = body, describe(renderErr), describe(sendErr)
	out.Unchanged = slices.Equal(before, after)
	return out, nil
}

func run() error {
	var in input
	if err := json.NewDecoder(os.Stdin).Decode(&in); err != nil {
		return err
	}
	out, err := observe(in)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(out)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
