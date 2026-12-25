package world

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

// Embedding Store leaves all mutating methods unavailable to a read-only chat.
type conversationStore struct {
	Store
	game Game
}

func (s conversationStore) Load(context.Context, int64) (Game, error) { return s.game, nil }

func TestDialogueModelCanOnlyChooseVerifiedLinesAndFallsBackWhenInvalid(t *testing.T) {
	g := NewGame()
	g.Revision = 7
	a := &g.Animals[0]
	a.Affinity = 24
	g.Animals[1].Memory = "只属于赤尾的往事"
	q := Question{Revision: 7, Name: a.Name, Topic: "你还记得我吗？"}
	options := g.answers(a, q.Topic)
	if len(options) < 2 {
		t.Fatalf("missing alternate answers: %v", options)
	}
	for _, test := range []struct {
		response string
		status   int
		ai       bool
	}{
		{`{"Index":1}`, 200, true},
		{`{"Index":1,"Text":"一段编造的故事"}`, 200, true},
		{`{"Index":-1}`, 200, false},
		{`{"Index":2}`, 200, false},
		{`{"Index":0.5}`, 200, false},
		{`{"Text":"一段编造的故事"}`, 200, false},
		{`not-json`, 200, false},
		{`{"Index":1}`, 500, false},
	} {
		calls := 0
		m := &Model{URL: "https://example.invalid", Name: "test", Client: &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
			calls++
			body, err := io.ReadAll(r.Body)
			if err != nil || strings.Contains(string(body), "赤尾") || !strings.Contains(string(body), options[1]) {
				t.Fatalf("unexpected model input: %s %v", body, err)
			}
			data, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": test.response}}}})
			return &http.Response{StatusCode: test.status, Body: io.NopCloser(strings.NewReader(string(data)))}, nil
		})}}
		svc := Service{Store: conversationStore{game: g}, Model: m}
		answer, err := svc.Ask(t.Context(), 1, q)
		if err != nil || answer.AI != test.ai || answer.Text != options[flag(test.ai)] {
			t.Fatalf("response %s: %v %v", test.response, answer, err)
		}
		if _, err = svc.Ask(t.Context(), 1, Question{Revision: 6, Name: q.Name, Topic: q.Topic}); !errors.Is(err, ErrConflict) {
			t.Fatal("stale question", err)
		}
		if _, err = svc.Ask(t.Context(), 1, Question{Revision: 7, Name: q.Name, Topic: "新增一只动物"}); !errors.Is(err, ErrAction) {
			t.Fatal("invalid question", err)
		}
		if calls != 1 {
			t.Fatal("model saw invalid or stale input")
		}
	}
}

func TestOfflineConversationUsesCurrentFactsAndDoesNotRepeatLocation(t *testing.T) {
	g := NewGame()
	a := &g.Animals[0]
	before, _ := json.Marshal(g)
	for _, line := range g.answers(a, "今天过得怎样？") {
		if strings.Count(line, g.habitat(a.Pos)) > 1 {
			t.Fatal(line)
		}
	}
	answer, err := (Service{Store: conversationStore{game: g}}).Ask(t.Context(), 1, Question{Name: a.Name, Topic: "你还记得我吗？"})
	after, _ := json.Marshal(g)
	if err != nil || answer.AI || !bytes.Equal(before, after) || strings.Contains(answer.Text, "喂过我") {
		t.Fatal(answer, err)
	}
	a.Lesson = &Lesson{Cell: 0, Teacher: "小灰"}
	lines := g.answers(a, "你记得哪些地方？")
	if !strings.Contains(lines[0], "小灰") || !strings.Contains(lines[0], location(0)) || strings.Contains(lines[0], "吃到过") {
		t.Fatal(lines)
	}
}
