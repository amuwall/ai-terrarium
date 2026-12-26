package world

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"
)

type Model struct {
	URL, Key, Name string
	Client         *http.Client
}

var traits = []string{"好奇", "胆小", "懒惰", "活泼"}

type advice struct {
	Trait, Plan string
	Memory      *int
	Ending      string
}

func (m *Model) enabled() bool {
	return m != nil && m.URL != "" && m.Name != ""
}

// A save can outlive the model configuration that produced its diary.
func (s Service) Load(ctx context.Context, id int64) (Game, error) {
	g, err := s.Store.Load(ctx, id)
	if err == nil && !s.Model.enabled() {
		g.AI = "本地模拟"
	}
	return g, err
}

// Only let the model select verified experiences and a narrative voice.
func (m *Model) advise(ctx context.Context, g *Game) {
	if !m.enabled() || len(g.Animals) == 0 {
		return
	}
	i := ((g.Tick - 1) / 20) % len(g.Animals)
	a := &g.Animals[i]
	g.AI = "AI 暂不可用 · 本地模拟"
	profile := *a
	profile.Sketches = nil
	profile.FirstPage = nil
	facts := map[string]any{"animal": profile, "tiles": g.Tiles, "tick": g.Tick}
	const prompt = `为动物生成性格，依据状态建议下一行动，选一条重要日记作为记忆，并为最新事件选择第一人称叙事结尾。只返回 JSON。Trait 为好奇、胆小、懒惰或活泼，Plan 为探索、觅食或休息，Memory 为 Diary 从零开始的整数索引，Ending 从“我想记住这一刻。”“真想再看看周围。”“我有点紧张。”“我很开心。”中选一句。`
	var v advice
	if !m.complete(ctx, prompt, facts, &v) || v.Memory == nil || *v.Memory < 0 || *v.Memory >= len(a.Diary) ||
		!slices.Contains(traits, v.Trait) ||
		!slices.Contains([]string{"探索", "觅食", "休息"}, v.Plan) ||
		!slices.Contains([]string{"我想记住这一刻。", "真想再看看周围。", "我有点紧张。", "我很开心。"}, v.Ending) {
		return
	}
	if !a.Inspired {
		a.Trait = v.Trait
		a.Inspired = true
	}
	a.Plan = v.Plan
	a.Memory = a.Diary[*v.Memory]
	if !strings.Contains(a.Diary[0], "「") {
		a.Diary[0] += "「" + v.Ending + "」"
		g.record(nil, a.Name+"写下日记「"+a.Diary[0]+"」")
	}
	g.AI = "AI · " + a.Name
}

func (s Service) Play(ctx context.Context, id int64, c Command) (Game, error) {
	g, err := s.Load(ctx, id)
	if err != nil {
		return Game{}, err
	}
	autonomous := g.locked()
	if err = g.Apply(c); err != nil {
		return Game{}, err
	}
	if !autonomous && c.Tool == "推进" && g.Tick%20 == 1 {
		s.Model.advise(ctx, &g)
	}
	g.Revision++
	return g, s.Save(ctx, id, g)
}

func (m *Model) complete(ctx context.Context, prompt string, input, output any) bool {
	if !m.enabled() {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	facts, err := json.Marshal(input)
	if err != nil {
		return false
	}
	body, _ := json.Marshal(map[string]any{"model": m.Name, "messages": []map[string]string{
		{"role": "system", "content": prompt},
		{"role": "user", "content": string(facts)},
	}})
	req, err := http.NewRequestWithContext(ctx, "POST", m.URL, bytes.NewReader(body))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	if m.Key != "" {
		req.Header.Set("Authorization", "Bearer "+m.Key)
	}
	client := m.Client
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	var reply struct {
		Choices []struct{ Message struct{ Content string } }
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&reply) != nil || len(reply.Choices) == 0 {
		return false
	}
	return json.Unmarshal([]byte(reply.Choices[0].Message.Content), output) == nil
}
